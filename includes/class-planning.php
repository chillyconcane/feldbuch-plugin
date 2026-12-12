<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** Kulturplanung (mehrjährig), Erträge (aus Ernte-Einträgen) und Betriebskennungen je Land. */
class Feldbuch_Planning {

	const IDENT_KINDS = array( 'betriebsnr', 'uid', 'bio', 'sonstige' );
	const STATUS      = array( 'geplant', 'angebaut', 'abgeschlossen' );

	public static function routes( $r, $farm ) {
		$R = 'Feldbuch_REST';
		$r( '/farms/(?P<id>\d+)/plans', 'GET', array( __CLASS__, 'plans_list' ), array( $R, 'perm_read' ), $farm );
		$r( '/farms/(?P<id>\d+)/plans', 'POST', array( __CLASS__, 'plan_save' ), array( $R, 'perm_write' ), $farm );
		$r( '/farms/(?P<id>\d+)/plans/(?P<pid>\d+)', 'DELETE', array( __CLASS__, 'plan_delete' ), array( $R, 'perm_write' ), $farm );
		$r( '/farms/(?P<id>\d+)/yields', 'GET', array( __CLASS__, 'yields' ), array( $R, 'perm_read' ), $farm );
		$r( '/farms/(?P<id>\d+)/idents', 'GET', array( __CLASS__, 'idents_list' ), array( $R, 'perm_read' ), $farm );
		$r( '/farms/(?P<id>\d+)/idents', 'POST', array( __CLASS__, 'ident_add' ), array( $R, 'perm_owner' ), $farm );
		$r( '/farms/(?P<id>\d+)/idents/(?P<iid>\d+)', 'DELETE', array( __CLASS__, 'ident_delete' ), array( $R, 'perm_owner' ), $farm );
	}

	/* ---------- Planung ---------- */

	private static function plan_out( $p ) {
		$hy = $p->harvest_date ? (int) substr( $p->harvest_date, 0, 4 ) : 0;
		$display_year = $hy > 0 ? $hy : (int) $p->plan_year;
		return array(
			'id'           => (int) $p->id,
			'field_id'     => (int) $p->field_id,
			'year'         => $display_year,
			'plan_year'    => (int) $p->plan_year,
			'crop'         => $p->crop,
			'variety'      => $p->variety,
			'eppo_code'    => $p->eppo_code,
			'sow_date'     => $p->sow_date,
			'harvest_date' => $p->harvest_date,
			'status'       => $p->status,
			'notes'        => $p->notes,
		);
	}

	public static function plans_list( $req ) {
		global $wpdb;
		$rows = $wpdb->get_results(
			$wpdb->prepare( 'SELECT * FROM ' . Feldbuch_DB::t( 'plan' ) . ' WHERE farm_id=%d ORDER BY plan_year, id', (int) $req['id'] )
		);
		return array_map( array( __CLASS__, 'plan_out' ), $rows );
	}

	public static function plan_save( $req ) {
		global $wpdb;
		$farm = (int) ( $req->get_url_params()['id'] ?? 0 );
		$p    = $req->get_json_params() ?: $req->get_params();
		$fid  = (int) ( $p['field_id'] ?? 0 );
		$year = (int) ( $p['year'] ?? 0 );
		$harvest_date = Feldbuch_REST::date_or_null( $p['harvest_date'] ?? '' );
		if ( $harvest_date ) {
			$hy = (int) substr( $harvest_date, 0, 4 );
			if ( $hy >= 2000 && $hy <= 2100 ) {
				$year = $hy;
			}
		}
		if ( $year < 2000 || $year > 2100 ) {
			return new WP_Error( 'feldbuch_year', 'Ungültiges Jahr.', array( 'status' => 400 ) );
		}
		$owns = $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . Feldbuch_DB::t( 'field' ) . ' WHERE id=%d AND farm_id=%d', $fid, $farm ) );
		if ( ! $owns ) {
			return new WP_Error( 'feldbuch_field', 'Fläche nicht gefunden.', array( 'status' => 404 ) );
		}
		$crop = sanitize_text_field( (string) ( $p['crop'] ?? '' ) );
		if ( '' === $crop ) {
			return new WP_Error( 'feldbuch_crop', 'Bitte eine Kultur angeben.', array( 'status' => 400 ) );
		}
		$data = array(
			'field_id'     => $fid,
			'plan_year'    => $year,
			'crop'         => $crop,
			'variety'      => sanitize_text_field( (string) ( $p['variety'] ?? '' ) ),
			'eppo_code'    => strtoupper( preg_replace( '/[^A-Za-z0-9]/', '', (string) ( $p['eppo_code'] ?? '' ) ) ),
			'sow_date'     => Feldbuch_REST::date_or_null( $p['sow_date'] ?? '' ),
			'harvest_date' => $harvest_date,
			'status'       => in_array( $p['status'] ?? '', self::STATUS, true ) ? $p['status'] : 'geplant',
			'notes'        => sanitize_textarea_field( (string) ( $p['notes'] ?? '' ) ),
		);
		$pid = (int) ( $p['plan_id'] ?? $p['id'] ?? 0 );
		if ( $pid ) {
			$wpdb->update( Feldbuch_DB::t( 'plan' ), $data, array( 'id' => $pid, 'farm_id' => $farm ) );
			return array( 'id' => $pid );
		}
		$data['farm_id']    = $farm;
		$data['created_at'] = current_time( 'mysql' );
		$wpdb->insert( Feldbuch_DB::t( 'plan' ), $data );
		return array( 'id' => (int) $wpdb->insert_id );
	}

	public static function plan_delete( $req ) {
		global $wpdb;
		$wpdb->delete( Feldbuch_DB::t( 'plan' ), array( 'id' => (int) $req['pid'], 'farm_id' => (int) $req['id'] ) );
		return array( 'deleted' => true );
	}

	/* ---------- Erträge ---------- */

	/** Ernte-Einträge je Fläche, Jahr, Kultur und Einheit; Menge gesamt und je Hektar. */
	public static function yields( $req ) {
		global $wpdb;
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT e.field_id, f.name AS field_name, f.area_ha, YEAR(e.entry_date) AS y, e.crop, e.unit, e.amount_per_ha, e.total_amount, e.treated_area_ha FROM '
				. Feldbuch_DB::t( 'entry' ) . ' e JOIN ' . Feldbuch_DB::t( 'field' ) . " f ON f.id=e.field_id WHERE e.farm_id=%d AND e.type='ernte' AND e.voided_at IS NULL ORDER BY e.entry_date",
				(int) $req['id']
			)
		);
		$agg = array();
		foreach ( $rows as $e ) {
			$crop = '' !== $e->crop ? $e->crop : '';
			$key  = $e->field_id . '|' . $e->y . '|' . $crop . '|' . $e->unit;
			if ( ! isset( $agg[ $key ] ) ) {
				$agg[ $key ] = array(
					'field_id'   => (int) $e->field_id,
					'field_name' => $e->field_name,
					'year'       => (int) $e->y,
					'crop'       => $crop,
					'unit'       => $e->unit,
					'n'          => 0,
					'total'      => 0.0,
					'area_ha'    => 0.0,
					'sum_per_ha' => 0.0,
					'n_per_ha'   => 0,
				);
			}
			$a = &$agg[ $key ];
			++$a['n'];
			if ( null !== $e->total_amount ) {
				$a['total'] += (float) $e->total_amount;
			}
			if ( null !== $e->treated_area_ha ) {
				$a['area_ha'] += (float) $e->treated_area_ha;
			}
			if ( null !== $e->amount_per_ha ) {
				$a['sum_per_ha'] += (float) $e->amount_per_ha;
				++$a['n_per_ha'];
			}
			unset( $a );
		}
		$out = array();
		foreach ( $agg as $a ) {
			$per_ha = null;
			if ( $a['total'] > 0 && $a['area_ha'] > 0 ) {
				$per_ha = round( $a['total'] / $a['area_ha'], 2 );
			} elseif ( $a['n_per_ha'] ) {
				$per_ha = round( $a['sum_per_ha'] / $a['n_per_ha'], 2 );
			}
			$out[] = array(
				'field_id'   => $a['field_id'],
				'field_name' => $a['field_name'],
				'year'       => $a['year'],
				'crop'       => $a['crop'],
				'unit'       => $a['unit'],
				'entries'    => $a['n'],
				'total'      => $a['total'] > 0 ? round( $a['total'], 2 ) : null,
				'per_ha'     => $per_ha,
			);
		}
		usort(
			$out,
			function ( $x, $y ) {
				return $y['year'] <=> $x['year'] ?: strcmp( $x['field_name'], $y['field_name'] );
			}
		);
		return $out;
	}

	/* ---------- Betriebskennungen ---------- */

	public static function idents_list( $req ) {
		global $wpdb;
		$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT id, country, kind, number FROM ' . Feldbuch_DB::t( 'farm_ident' ) . ' WHERE farm_id=%d ORDER BY country, kind', (int) $req['id'] ) );
		return array_map(
			function ( $i ) {
				return array( 'id' => (int) $i->id, 'country' => $i->country, 'kind' => $i->kind, 'number' => $i->number );
			},
			$rows
		);
	}

	public static function ident_add( $req ) {
		global $wpdb;
		$p      = $req->get_json_params() ?: $req->get_params();
		$number = sanitize_text_field( (string) ( $p['number'] ?? '' ) );
		if ( '' === $number ) {
			return new WP_Error( 'feldbuch_ident', 'Bitte eine Nummer angeben.', array( 'status' => 400 ) );
		}
		$wpdb->insert(
			Feldbuch_DB::t( 'farm_ident' ),
			array(
				'farm_id'    => (int) $req['id'],
				'country'    => Feldbuch_REST::country( $p['country'] ?? '' ),
				'kind'       => in_array( $p['kind'] ?? '', self::IDENT_KINDS, true ) ? $p['kind'] : 'betriebsnr',
				'number'     => $number,
				'created_at' => current_time( 'mysql' ),
			)
		);
		return array( 'id' => (int) $wpdb->insert_id );
	}

	public static function ident_delete( $req ) {
		global $wpdb;
		$wpdb->delete( Feldbuch_DB::t( 'farm_ident' ), array( 'id' => (int) $req['iid'], 'farm_id' => (int) $req['id'] ) );
		return array( 'deleted' => true );
	}
}
