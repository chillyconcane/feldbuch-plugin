<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once FELDBUCH_DIR . 'lib/fpdf/fpdf.php';

/** Aufzeichnungsprotokoll als PDF (A4 quer). FPDF kennt nur Windows-1252, daher Umwandlung der Texte. */
class Feldbuch_PDF extends FPDF {

	public $farm_title = '';
	public $range      = '';
	private $widths    = array( 26, 34, 34, 20, 22, 44, 20, 16, 18, 27, 16 );
	private $heads     = array( 'Durchgeführt', 'Erfasst', 'Fläche', 'Kultur', 'Tätigkeit', 'Mittel / Produkt (Zul.-Nr.)', 'Menge', 'Fläche ha', 'Gesamt', 'Grund / Bemerkung', 'Anwender' );

	public static function txt( $s ) {
		$s = (string) $s;
		$c = function_exists( 'mb_convert_encoding' ) ? mb_convert_encoding( $s, 'Windows-1252', 'UTF-8' ) : utf8_decode( $s );
		return $c;
	}

	public static function type_label( $t ) {
		$m = array(
			'pflanzenschutz'   => 'Pflanzenschutz',
			'pflanzenstaerkung' => 'Pflanzenstärkung/Biologika',
			'beikraut'         => 'Beikrautregulierung',
			'rodung'           => 'Rodung/Entnahme',
			'duengung'         => 'Düngung',
			'bodenbearbeitung' => 'Bodenbearbeitung',
			'bewaesserung'     => 'Bewässerung',
			'aussaat'          => 'Aussaat',
			'pflanzung'        => 'Pflanzung',
			'schnitt'          => 'Schnitt/Laubarbeit',
			'mahd'             => 'Mahd/Mulchen',
			'beweidung'        => 'Beweidung',
			'bodenprobe'       => 'Bodenprobe/Analyse',
			'kontrolle'        => 'Kontrolle/Monitoring',
			'ernte'            => 'Ernte',
			'sonstiges'        => 'Sonstiges',
		);
		return $m[ $t ] ?? $t;
	}

	public static function render_report( $farm, $entries, $from, $to ) {
		$pdf             = new self( 'L', 'mm', 'A4' );
		$pdf->farm_title = $farm ? $farm->name . ( $farm->betriebsnummer ? '  |  Betriebsnr. ' . $farm->betriebsnummer : '' ) : '';
		$from_ok         = preg_match( '/^\d{4}-\d{2}-\d{2}$/', $from ) ? date_i18n( 'd.m.Y', strtotime( $from ) ) : '';
		$to_ok           = preg_match( '/^\d{4}-\d{2}-\d{2}$/', $to ) ? date_i18n( 'd.m.Y', strtotime( $to ) ) : '';
		$pdf->range      = ( $from_ok || $to_ok ) ? 'Zeitraum: ' . ( $from_ok ?: '...' ) . ' bis ' . ( $to_ok ?: '...' ) : 'Zeitraum: alle Einträge';
		$pdf->SetTitle( self::txt( 'Aufzeichnungen ' . ( $farm ? $farm->name : '' ) ) );
		$pdf->SetAutoPageBreak( true, 15 );
		$pdf->AddPage();
		$pdf->SetFont( 'Arial', '', 8 );

		if ( ! $entries ) {
			$pdf->Cell( 0, 8, self::txt( 'Keine Einträge im gewählten Zeitraum.' ), 0, 1 );
		}
		// chronologisch aufsteigend wie im Betriebsheft
		foreach ( array_reverse( $entries ) as $e ) {
			$amount = null !== $e->amount_per_ha ? rtrim( rtrim( number_format( (float) $e->amount_per_ha, 3, ',', '' ), '0' ), ',' ) . ' ' . $e->unit : '';
			$total  = null !== $e->total_amount ? rtrim( rtrim( number_format( (float) $e->total_amount, 3, ',', '' ), '0' ), ',' ) . ' ' . preg_replace( '#/ha$#', '', $e->unit ) : '';
			$prod   = trim( $e->product . ( $e->reg_nr ? ' (' . $e->reg_nr . ')' : '' ) . ( $e->device_name ? ' | Gerät: ' . $e->device_name . ( $e->device2_name ? ' + ' . $e->device2_name : '' ) : '' ) . ( $e->hours ? ' | ' . rtrim( rtrim( number_format( (float) $e->hours, 2, ',', '' ), '0' ), ',' ) . ' h' : '' ), ' |' );
			$extra  = array();
			if ( $e->eppo_code ) {
				$extra[] = 'EPPO ' . $e->eppo_code;
			}
			if ( $e->bbch ) {
				$extra[] = 'BBCH ' . $e->bbch;
			}
			if ( $e->app_type ) {
				$extra[] = ucfirst( $e->app_type );
			}
			$ctr = $e->geojson ? Feldbuch_Geo::center( $e->geojson ) : null;
			if ( $ctr ) {
				$extra[] = 'Lage ' . number_format( $ctr[0], 5, ',', '' ) . ' N, ' . number_format( $ctr[1], 5, ',', '' ) . ' O';
			}
			if ( $e->voided_at ) {
				$extra[] = ( $e->superseded_by ? 'BERICHTIGT durch neueren Eintrag' : 'STORNIERT' ) . ' am ' . date_i18n( 'd.m.Y', strtotime( $e->voided_at ) ) . ( $e->voided_by ? ' (' . $e->voided_by . ')' : '' );
			}
			if ( $e->corrects_id ) {
				$extra[] = 'Berichtigung zu früherem Eintrag';
			}
			$why    = trim( ( $extra ? implode( ' | ', $extra ) . ' | ' : '' ) . $e->reason . ( $e->waiting_days ? ' | Wartefrist ' . $e->waiting_days . ' d' : '' ) . ( $e->weather ? ' | ' . $e->weather : '' ) . ( $e->notes ? ' | ' . $e->notes : '' ), ' |' );
			$flabel = trim( $e->field_name . ( $e->field_ref ? ' [' . $e->field_ref . ']' : '' ) );
			if ( ! empty( $e->field_parcels ) ) {
				$flabel .= ' ' . implode( ', ', array_map( function ( $x ) { return 'KG ' . $x['kg'] . ' Gst ' . $x['gnr']; }, $e->field_parcels ) );
			}
			$recv_by = $e->creator_name ?: $e->user_name;
			$late    = Feldbuch_Entry_Time::late_note( $e );
			$capt    = Feldbuch_Entry_Time::captured_display( $e );
			$recv    = trim( Feldbuch_Entry_Time::received_display( $e ) . ( $recv_by ? "\n" . $recv_by : '' ) . ( $capt ? "\nam Gerät erfasst: " . $capt : '' ) . ( $late ? "\n" . $late : '' ) );
			$pdf->SetTextColor( $e->voided_at ? 128 : 0 );
			$pdf->Row(
				array(
					Feldbuch_Entry_Time::performed_display( $e ),
					$recv,
					$flabel,
					$e->crop,
					self::type_label( $e->type ),
					$prod,
					$amount,
					null !== $e->treated_area_ha ? number_format( (float) $e->treated_area_ha, 2, ',', '' ) : '',
					$total,
					$why,
					$e->operator ?: $e->user_name,
				)
			);
		}
		$pdf->SetTextColor( 0 );
		$pdf->Ln( 4 );
		$pdf->SetFont( 'Arial', 'I', 7 );
		$pdf->Cell( 0, 4, self::txt( 'Stornierte und berichtigte Einträge sind grau markiert; sie bleiben als Nachweis erhalten und werden nie gelöscht.' ), 0, 1 );
		$pdf->Cell( 0, 4, self::txt( 'Zeitzone: ' . Feldbuch_Entry_Time::timezone_label() . '. „Erfasst“ ist der serverseitige Zeitpunkt; bei alten Einträgen ohne eindeutige Zeit ist die damalige Ortszeit angegeben.' ), 0, 1 );
		$pdf->Cell( 0, 4, self::txt( 'Erstellt am ' . date_i18n( 'd.m.Y H:i' ) . ' mit agridoc. Die Angaben beruhen auf den Eingaben des Betriebs.' ), 0, 1 );

		nocache_headers();
		$pdf->Output( 'I', 'aufzeichnungen-' . gmdate( 'Y-m-d' ) . '.pdf' );
	}

	public function Header() {
		$this->SetFont( 'Arial', 'B', 13 );
		$this->Cell( 0, 7, self::txt( 'Aufzeichnungen – ' . $this->farm_title ), 0, 1 );
		$this->SetFont( 'Arial', '', 9 );
		$this->Cell( 0, 5, self::txt( $this->range ), 0, 1 );
		$this->Ln( 2 );
		$this->SetFont( 'Arial', 'B', 8 );
		$this->SetFillColor( 225, 232, 220 );
		foreach ( $this->heads as $i => $h ) {
			$this->Cell( $this->widths[ $i ], 6, self::txt( $h ), 1, 0, 'L', true );
		}
		$this->Ln();
		$this->SetFont( 'Arial', '', 8 );
	}

	public function Footer() {
		$this->SetY( -10 );
		$this->SetFont( 'Arial', '', 8 );
		$this->Cell( 0, 5, self::txt( 'Seite ' . $this->PageNo() ), 0, 0, 'C' );
	}

	/** Tabellenzeile mit automatischem Zeilenumbruch je Zelle. */
	public function Row( $data ) {
		$data = array_map( array( __CLASS__, 'txt' ), $data );
		$nb   = 1;
		foreach ( $data as $i => $d ) {
			$nb = max( $nb, $this->NbLines( $this->widths[ $i ], $d ) );
		}
		$h = 4.2 * $nb + 1;
		if ( $this->GetY() + $h > $this->PageBreakTrigger ) {
			$this->AddPage( $this->CurOrientation );
		}
		foreach ( $data as $i => $d ) {
			$w = $this->widths[ $i ];
			$x = $this->GetX();
			$y = $this->GetY();
			$this->Rect( $x, $y, $w, $h );
			$this->MultiCell( $w, 4.2, $d, 0, 'L' );
			$this->SetXY( $x + $w, $y );
		}
		$this->Ln( $h );
	}

	/** Anzahl Zeilen, die ein Text in Breite $w braucht (aus dem FPDF-Tutorial). */
	private function NbLines( $w, $txt ) {
		$cw = $this->CurrentFont['cw'];
		if ( 0 === $w ) {
			$w = $this->w - $this->rMargin - $this->x;
		}
		$wmax = ( $w - 2 * $this->cMargin ) * 1000 / $this->FontSize;
		$s    = str_replace( "\r", '', (string) $txt );
		$nb   = strlen( $s );
		if ( $nb > 0 && "\n" === $s[ $nb - 1 ] ) {
			--$nb;
		}
		$sep = -1;
		$i   = 0;
		$j   = 0;
		$l   = 0;
		$nl  = 1;
		while ( $i < $nb ) {
			$c = $s[ $i ];
			if ( "\n" === $c ) {
				++$i;
				$sep = -1;
				$j   = $i;
				$l   = 0;
				++$nl;
				continue;
			}
			if ( ' ' === $c ) {
				$sep = $i;
			}
			$l += $cw[ $c ];
			if ( $l > $wmax ) {
				if ( -1 === $sep ) {
					if ( $i === $j ) {
						++$i;
					}
				} else {
					$i = $sep + 1;
				}
				$sep = -1;
				$j   = $i;
				$l   = 0;
				++$nl;
			} else {
				++$i;
			}
		}
		return $nl;
	}
}
