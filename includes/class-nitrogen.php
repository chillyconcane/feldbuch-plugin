<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once FELDBUCH_DIR . 'lib/fpdf/fpdf.php';

/**
 * Stickstoff-Jahresrechnung je Betrieb (Hilfe für die Düngeaufzeichnung nach Nitrat-Aktionsprogramm-Verordnung, NAPV).
 * Bedarf je Fläche trägt der Betrieb selbst ein (Richtwerte siehe NAPV bzw. Düngerrechner der Landwirtschaftskammer),
 * ausgebracht wird aus den Düngungs-Einträgen mit der Einheit „kg N/ha“ summiert. Stornierte Einträge zählen nicht.
 * Das ist eine Aufzeichnungshilfe, keine Rechtsberatung.
 */
class Feldbuch_Nitrogen {

	const UNIT = 'kg N/ha';

	public static function routes( $r, $farm ) {
		$R = 'Feldbuch_REST';
		$r( '/farms/(?P<id>\d+)/nbalance', 'GET', array( __CLASS__, 'get' ), array( $R, 'perm_read' ), $farm );
		$r( '/farms/(?P<id>\d+)/nbalance', 'POST', array( __CLASS__, 'save' ), array( $R, 'perm_write' ), $farm );
		$r( '/farms/(?P<id>\d+)/nbalance/pdf', 'GET', array( __CLASS__, 'pdf' ), array( $R, 'perm_read' ), $farm );
	}

	private static function year( $req ) {
		$y = (int) $req->get_param( 'year' );
		return ( $y >= 2000 && $y <= 2100 ) ? $y : (int) current_time( 'Y' );
	}

	private static function num( $v ) {
		if ( null === $v || '' === $v ) {
			return null;
		}
		$v = str_replace( ',', '.', (string) $v );
		return is_numeric( $v ) ? (float) $v : null;
	}

	public static function data( $farm, $year ) {
		global $wpdb;
		$fields = $wpdb->get_results( $wpdb->prepare( 'SELECT id, name, crop, area_ha FROM ' . Feldbuch_DB::t( 'field' ) . ' WHERE farm_id=%d AND archived=0 ORDER BY name', $farm ) );
		$needs  = array();
		foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT field_id, need_ha FROM ' . Feldbuch_DB::t( 'nneed' ) . ' WHERE farm_id=%d AND need_year=%d', $farm, $year ) ) as $n ) {
			$needs[ (int) $n->field_id ] = null === $n->need_ha ? null : (float) $n->need_ha;
		}
		$applied = array();
		foreach ( $wpdb->get_results(
			$wpdb->prepare(
				'SELECT field_id, SUM(amount_per_ha * treated_area_ha) AS n FROM ' . Feldbuch_DB::t( 'entry' ) . " WHERE farm_id=%d AND type='duengung' AND unit=%s AND voided_at IS NULL AND amount_per_ha IS NOT NULL AND treated_area_ha IS NOT NULL AND YEAR(entry_date)=%d GROUP BY field_id",
				$farm,
				self::UNIT,
				$year
			)
		) as $a ) {
			$applied[ (int) $a->field_id ] = (float) $a->n;
		}
		$skipped = (int) $wpdb->get_var(
			$wpdb->prepare(
				'SELECT COUNT(*) FROM ' . Feldbuch_DB::t( 'entry' ) . " WHERE farm_id=%d AND type='duengung' AND unit<>%s AND voided_at IS NULL AND YEAR(entry_date)=%d",
				$farm,
				self::UNIT,
				$year
			)
		);
		$plans = array();
		foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT field_id, crop FROM ' . Feldbuch_DB::t( 'plan' ) . ' WHERE farm_id=%d AND COALESCE(YEAR(harvest_date), plan_year)=%d ORDER BY id', $farm, $year ) ) as $p ) {
			$plans[ (int) $p->field_id ] = $p->crop;
		}
		$rows = array();
		$sum  = array( 'area' => 0.0, 'need' => 0.0, 'applied' => 0.0 );
		foreach ( $fields as $f ) {
			$id      = (int) $f->id;
			$area    = (float) $f->area_ha;
			$need_ha = $needs[ $id ] ?? null;
			$app     = $applied[ $id ] ?? 0.0;
			$total   = null !== $need_ha ? round( $need_ha * $area, 1 ) : null;
			$rows[]  = array(
				'field_id'   => $id,
				'name'       => $f->name,
				'crop'       => $plans[ $id ] ?? $f->crop,
				'area_ha'    => $area,
				'need_ha'    => $need_ha,
				'need_total' => $total,
				'applied_n'  => round( $app, 1 ),
			);
			$sum['area']    += $area;
			$sum['need']    += (float) $total;
			$sum['applied'] += $app;
		}
		$b    = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . Feldbuch_DB::t( 'nbalance' ) . ' WHERE farm_id=%d AND bal_year=%d', $farm, $year ) );
		$farm_row = array(
			'animal_n' => $b && null !== $b->animal_n ? (float) $b->animal_n : null,
			'given_n'  => $b && null !== $b->given_n ? (float) $b->given_n : null,
			'taken_n'  => $b && null !== $b->taken_n ? (float) $b->taken_n : null,
			'notes'    => $b ? (string) $b->notes : '',
			'saved_at' => $b ? $b->saved_at : null,
		);
		return array(
			'year'    => $year,
			'fields'  => $rows,
			'farm'    => $farm_row,
			'totals'  => array(
				'area_ha' => round( $sum['area'], 2 ),
				'need'    => round( $sum['need'], 1 ),
				'applied' => round( $sum['applied'], 1 ),
			),
			'skipped' => $skipped,
		);
	}

	public static function get( $req ) {
		return self::data( (int) $req['id'], self::year( $req ) );
	}

	public static function save( $req ) {
		global $wpdb;
		$farm = (int) $req['id'];
		$p    = $req->get_json_params() ?: array();
		$year = (int) ( $p['year'] ?? 0 );
		if ( $year < 2000 || $year > 2100 ) {
			return new WP_Error( 'feldbuch_n', 'Jahr ungültig.', array( 'status' => 400 ) );
		}
		$row = array(
			'animal_n' => self::num( $p['animal_n'] ?? null ),
			'given_n'  => self::num( $p['given_n'] ?? null ),
			'taken_n'  => self::num( $p['taken_n'] ?? null ),
			'notes'    => sanitize_textarea_field( (string) ( $p['notes'] ?? '' ) ),
			'saved_at' => current_time( 'mysql' ),
		);
		$id = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . Feldbuch_DB::t( 'nbalance' ) . ' WHERE farm_id=%d AND bal_year=%d', $farm, $year ) );
		if ( $id ) {
			$wpdb->update( Feldbuch_DB::t( 'nbalance' ), $row, array( 'id' => $id ) );
		} else {
			$wpdb->insert( Feldbuch_DB::t( 'nbalance' ), $row + array( 'farm_id' => $farm, 'bal_year' => $year ) );
		}
		foreach ( (array) ( $p['needs'] ?? array() ) as $n ) {
			$fid = (int) ( $n['field_id'] ?? 0 );
			if ( ! $fid || ! $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . Feldbuch_DB::t( 'field' ) . ' WHERE id=%d AND farm_id=%d', $fid, $farm ) ) ) {
				continue;
			}
			$val = self::num( $n['need_ha'] ?? null );
			$nid = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . Feldbuch_DB::t( 'nneed' ) . ' WHERE field_id=%d AND need_year=%d', $fid, $year ) );
			if ( $nid ) {
				$wpdb->update( Feldbuch_DB::t( 'nneed' ), array( 'need_ha' => $val ), array( 'id' => $nid ) );
			} else {
				$wpdb->insert( Feldbuch_DB::t( 'nneed' ), array( 'farm_id' => $farm, 'field_id' => $fid, 'need_year' => $year, 'need_ha' => $val ) );
			}
		}
		return self::data( $farm, $year );
	}

	public static function pdf( $req ) {
		$farm = Feldbuch_DB::get_farm( (int) $req['id'] );
		$year = self::year( $req );
		$d    = self::data( (int) $req['id'], $year );
		$t    = array( 'Feldbuch_PDF', 'txt' );
		$n    = function ( $v, $dec = 1 ) {
			return null === $v ? '' : number_format( (float) $v, $dec, ',', '.' );
		};
		$pdf = new Feldbuch_NPDF( 'P', 'mm', 'A4' );
		$pdf->title_txt = 'Stickstoff-Jahresrechnung ' . $year . ' - ' . ( $farm ? $farm->name : '' ) . ( $farm && $farm->betriebsnummer ? '  |  Betriebsnr. ' . $farm->betriebsnummer : '' );
		$pdf->SetAutoPageBreak( true, 15 );
		$pdf->AddPage();
		$pdf->SetFont( 'Arial', 'B', 8 );
		$pdf->SetFillColor( 225, 232, 220 );
		$w    = array( 50, 32, 16, 24, 24, 24 );
		$head = array( 'Fläche', 'Kultur', 'ha', 'Bedarf kg N/ha', 'Bedarf kg N', 'Ausgebracht kg N' );
		foreach ( $head as $i => $h ) {
			$pdf->Cell( $w[ $i ], 6, call_user_func( $t, $h ), 1, 0, 'L', true );
		}
		$pdf->Ln();
		$pdf->SetFont( 'Arial', '', 8 );
		foreach ( $d['fields'] as $r ) {
			$cells = array( $r['name'], $r['crop'], $n( $r['area_ha'], 2 ), $n( $r['need_ha'], 0 ), $n( $r['need_total'] ), $n( $r['applied_n'] ) );
			foreach ( $cells as $i => $c ) {
				$pdf->Cell( $w[ $i ], 6, call_user_func( $t, mb_substr( (string) $c, 0, 40 ) ), 1, 0, 'L' );
			}
			$pdf->Ln();
		}
		$pdf->SetFont( 'Arial', 'B', 8 );
		$sum = array( 'Summe', '', $n( $d['totals']['area_ha'], 2 ), '', $n( $d['totals']['need'] ), $n( $d['totals']['applied'] ) );
		foreach ( $sum as $i => $c ) {
			$pdf->Cell( $w[ $i ], 6, call_user_func( $t, $c ), 1, 0, 'L', true );
		}
		$pdf->Ln( 10 );
		$pdf->SetFont( 'Arial', '', 9 );
		$f = $d['farm'];
		$lines = array(
			'Differenz ausgebracht minus Bedarf: ' . $n( $d['totals']['applied'] - $d['totals']['need'] ) . ' kg N',
			'Stickstoffanfall aus der Tierhaltung: ' . ( null !== $f['animal_n'] ? $n( $f['animal_n'] ) . ' kg N' : '-' ),
			'Abgegebener Stickstoff aus Wirtschaftsdünger: ' . ( null !== $f['given_n'] ? $n( $f['given_n'] ) . ' kg N' : '-' ),
			'Übernommener Stickstoff aus Wirtschaftsdünger: ' . ( null !== $f['taken_n'] ? $n( $f['taken_n'] ) . ' kg N' : '-' ),
		);
		foreach ( $lines as $l ) {
			$pdf->Cell( 0, 5.5, call_user_func( $t, $l ), 0, 1 );
		}
		if ( '' !== $f['notes'] ) {
			$pdf->Ln( 2 );
			$pdf->MultiCell( 0, 5, call_user_func( $t, 'Bemerkung: ' . $f['notes'] ) );
		}
		$pdf->Ln( 4 );
		$pdf->SetFont( 'Arial', 'I', 7 );
		$pdf->MultiCell( 0, 4, call_user_func( $t, 'Ausgebracht = Summe der Düngungs-Einträge in kg N/ha mal behandelter Fläche, ohne stornierte Einträge. Der Bedarf wurde vom Betrieb eingetragen. Aufbewahrung mindestens 7 Jahre, Abschluss bis 31. Jänner des Folgejahres (NAPV). Erstellt am ' . date_i18n( 'd.m.Y H:i' ) . ' mit agridoc. Aufzeichnungshilfe, keine Rechtsberatung.' ) );
		nocache_headers();
		$pdf->Output( 'I', 'stickstoff-' . $year . '.pdf' );
		exit;
	}
}

class Feldbuch_NPDF extends FPDF {

	public $title_txt = '';

	public function Header() {
		$this->SetFont( 'Arial', 'B', 12 );
		$this->Cell( 0, 7, Feldbuch_PDF::txt( $this->title_txt ), 0, 1 );
		$this->Ln( 3 );
	}

	public function Footer() {
		$this->SetY( -10 );
		$this->SetFont( 'Arial', '', 8 );
		$this->Cell( 0, 5, Feldbuch_PDF::txt( 'Seite ' . $this->PageNo() ), 0, 0, 'C' );
	}
}
