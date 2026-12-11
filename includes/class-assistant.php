<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Assistenten im Eintragsformular. Der PSM-Assistent fragt das Pflanzenschutzmittelregister des BAES (Österreich)
 * live ab und liefert die für Kultur und Schädling freigegebenen Mittel. Es wird nichts dauerhaft importiert,
 * Antworten werden nur kurz zwischengespeichert.
 */
class Feldbuch_Assistant {

	const API      = 'https://psmregister.baes.gv.at/apipsm/api/v1/psm';
	const REGISTER = 'https://psmregister.baes.gv.at/de/main';

	public static function routes( $r, $farm ) {
		$R = 'Feldbuch_REST';
		$r( '/farms/(?P<id>\d+)/psm/suggest', 'GET', array( __CLASS__, 'suggest' ), array( $R, 'perm_entry_create' ), $farm );
		$r( '/farms/(?P<id>\d+)/psm/search', 'POST', array( __CLASS__, 'search' ), array( $R, 'perm_entry_create' ), $farm );
		$r( '/farms/(?P<id>\d+)/psm/detail', 'GET', array( __CLASS__, 'detail' ), array( $R, 'perm_entry_create' ), $farm );
	}

	/** Anfrage an das Register. Gibt array( Daten, Abrufzeit ) oder WP_Error zurück. Nur Erfolge werden zwischengespeichert. */
	private static function call( $method, $path, $query, $body, $ttl ) {
		$key = 'fb_psm_' . md5( $method . $path . wp_json_encode( array( $query, $body ) ) );
		$hit = get_transient( $key );
		if ( is_array( $hit ) ) {
			return $hit;
		}
		$url  = self::API . $path . ( $query ? '?' . http_build_query( $query ) : '' );
		$args = array(
			'timeout'    => 12,
			'user-agent' => 'Feldbuch-WordPress-Plugin/' . FELDBUCH_VERSION . ' (+https://github.com/chillyconcane/feldbuch-plugin)',
			'headers'    => array( 'Accept' => 'application/json', 'Accept-Language' => 'de' ),
		);
		if ( 'POST' === $method ) {
			$args['headers']['Content-Type'] = 'application/json';
			$args['body']                    = $body ? wp_json_encode( $body ) : '{}';
			$res                             = wp_remote_post( $url, $args );
		} else {
			$res = wp_remote_get( $url, $args );
		}
		$err = new WP_Error( 'feldbuch_psm', 'Das Pflanzenschutzmittelregister (BAES) ist gerade nicht erreichbar. Bitte später erneut versuchen oder das Mittel von Hand eintragen.', array( 'status' => 502 ) );
		if ( is_wp_error( $res ) || 200 !== (int) wp_remote_retrieve_response_code( $res ) ) {
			return $err;
		}
		$data = json_decode( wp_remote_retrieve_body( $res ), true );
		if ( ! is_array( $data ) ) {
			return $err;
		}
		$out = array( 'data' => $data, 'at' => current_time( 'mysql' ) );
		set_transient( $key, $out, $ttl );
		return $out;
	}

	private static function s( $v ) {
		return sanitize_text_field( is_scalar( $v ) ? (string) $v : '' );
	}

	/** Namensvorschläge für Kultur oder Schädling (exakte Registerbezeichnungen). */
	public static function suggest( $req ) {
		$type = 'pest' === $req->get_param( 'type' ) ? 'pest' : 'crop';
		$q    = self::s( $req->get_param( 'q' ) );
		if ( mb_strlen( $q ) < 2 ) {
			return array( 'items' => array() );
		}
		$r = self::call( 'GET', '/suggest-' . $type, array( 'searchString' => $q, 'page' => 1, 'size' => 10 ), null, 12 * HOUR_IN_SECONDS );
		if ( is_wp_error( $r ) ) {
			return $r;
		}
		$items = array();
		foreach ( (array) ( $r['data']['items'] ?? array() ) as $i ) {
			$items[] = self::s( $i );
		}
		return array( 'items' => $items );
	}

	/** Freigegebene Mittel für Kultur und Schädling. */
	public static function search( $req ) {
		$p    = $req->get_json_params() ?: array();
		$crop = self::s( $p['crop'] ?? '' );
		$pest = self::s( $p['pest'] ?? '' );
		$q    = self::s( $p['q'] ?? '' );
		if ( '' === $crop && '' === $q ) {
			return new WP_Error( 'feldbuch_psm', 'Bitte eine Kultur angeben.', array( 'status' => 400 ) );
		}
		$body = array( 'state' => array( 'AUTHORIZED', 'APPROVED' ) );
		if ( '' !== $crop ) {
			$body['crop'] = array( $crop );
		}
		if ( '' !== $q ) {
			$body['tradenameOrRegisterNumber'] = array( $q );
		}
		if ( '' !== $pest ) {
			$body['pest'] = array( $pest );
		}
		if ( ! empty( $p['bio'] ) ) {
			$body['bioProduct'] = true;
		}
		$r = self::call( 'POST', '/search', array( 'page' => 1, 'size' => 100 ), $body, HOUR_IN_SECONDS );
		if ( is_wp_error( $r ) ) {
			return $r;
		}
		$items = array();
		foreach ( (array) ( $r['data']['items'] ?? array() ) as $i ) {
			$items[] = array(
				'name'    => self::s( $i['tradeName'] ?? '' ),
				'reg_nr'  => self::s( $i['registrationNumber'] ?? '' ),
				'state'   => self::s( $i['state']['name'] ?? '' ),
				'expiry'  => self::s( $i['expiryDate'] ?? '' ),
				'actives' => array_map( array( __CLASS__, 's' ), (array) ( $i['activeSubstancesOrOrganisms'] ?? array() ) ),
				'bio'     => ! empty( $i['bioProduct'] ),
			);
		}
		return array(
			'items'    => $items,
			'total'    => (int) ( $r['data']['totalItems'] ?? count( $items ) ),
			'at'       => $r['at'],
			'source'   => 'BAES Pflanzenschutzmittel-Register',
			'register' => self::REGISTER,
		);
	}

	private static function names( $list ) {
		$out = array();
		foreach ( (array) $list as $x ) {
			$out[] = is_array( $x ) ? self::s( $x['value'] ?? '' ) : self::s( $x );
		}
		return $out;
	}

	/** Zahl aus dem Register bereinigen: Leerzeichen weg, Tausenderpunkt (1.500) entfernen, Komma als Dezimalzeichen. */
	private static function num( $v ) {
		$v = trim( self::s( $v ) );
		if ( '' === $v ) {
			return null;
		}
		if ( preg_match( '/^\d{1,3}(\.\d{3})+$/', $v ) ) {
			$v = str_replace( '.', '', $v );
		}
		$v = str_replace( ',', '.', $v );
		return is_numeric( $v ) ? (float) $v : null;
	}

	/** Wartezeit und Aufwandmenge der passenden Indikation eines Mittels. */
	public static function detail( $req ) {
		$reg  = self::s( $req->get_param( 'reg' ) );
		$crop = self::s( $req->get_param( 'crop' ) );
		$pest = self::s( $req->get_param( 'pest' ) );
		if ( ! preg_match( '/^[0-9A-Za-z\-\/]+$/', $reg ) ) {
			return new WP_Error( 'feldbuch_psm', 'Ungültige Zulassungsnummer.', array( 'status' => 400 ) );
		}
		$body = array();
		if ( '' !== $crop ) {
			$body['crop'] = array( $crop );
		}
		if ( '' !== $pest ) {
			$body['pest'] = array( $pest );
		}
		$l = self::call( 'POST', '/' . rawurlencode( $reg ) . '/indications', array( 'page' => 1, 'size' => 20 ), $body, 6 * HOUR_IN_SECONDS );
		if ( is_wp_error( $l ) ) {
			return $l;
		}
		$list = (array) ( $l['data']['items'] ?? array() );
		if ( ! $list ) {
			return array( 'reg_nr' => $reg, 'wait_days' => null, 'at' => $l['at'], 'note' => 'Keine passende Indikation gefunden.' );
		}
		$waits = array();
		$rate  = '';
		$ramt  = null;
		$runit = '';
		$water = '';
		$cond  = array();
		foreach ( array_slice( $list, 0, 5 ) as $ind ) {
			$nr = self::s( $ind['indicationNr'] ?? '' );
			if ( '' === $nr ) {
				continue;
			}
			$d = self::call( 'GET', '/' . rawurlencode( $reg ) . '/indications/' . rawurlencode( $nr ), array(), null, 6 * HOUR_IN_SECONDS );
			if ( is_wp_error( $d ) ) {
				return $d;
			}
			$x = $d['data']['indication'] ?? $d['data'];
			foreach ( (array) ( $x['preHarvestIntervalInDays'] ?? array() ) as $w ) {
				if ( preg_match( '/\d+/', (string) $w, $m ) ) {
					$waits[] = (int) $m[0];
				}
			}
			if ( '' === $rate && ! empty( $x['applicationRate'][0] ) ) {
				$a    = $x['applicationRate'][0];
				$rate  = trim( self::s( $a['explanations'] ?? '' ) . ' ' . self::s( $a['amount'] ?? '' ) . ' ' . self::s( $a['unit'] ?? '' ) );
				$ramt  = self::num( $a['amount'] ?? '' );
				$runit = trim( self::s( $a['unit'] ?? '' ) );
				$wf    = self::num( $a['waterVolumeFrom'] ?? '' );
				$wt    = self::num( $a['waterVolumeTo'] ?? '' );
				$water = null === $wt ? '' : ( ( null !== $wf ? rtrim( rtrim( number_format( $wf, 1, ',', '.' ), '0' ), ',' ) . ' bis ' : '' ) . rtrim( rtrim( number_format( $wt, 1, ',', '.' ), '0' ), ',' ) . ' ' . self::s( $a['waterVolumeUnit'] ?? '' ) );
			}
			foreach ( (array) ( $x['otherConditionsAndStatement'] ?? array() ) as $c ) {
				$t = self::s( is_array( $c ) ? ( $c['wording'] ?? '' ) : $c );
				if ( '' !== $t && count( $cond ) < 3 ) {
					$cond[] = $t;
				}
			}
		}
		return array(
			'reg_nr'     => $reg,
			'wait_days'  => $waits ? max( $waits ) : null,
			'rate'       => $rate,
			'rate_amount' => $ramt,
			'rate_unit'  => $runit,
			'water'      => $water ?? '',
			'conditions' => $cond,
			'at'         => $l['at'],
			'register'   => self::REGISTER,
		);
	}
}
