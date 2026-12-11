<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Zeitangaben je Eintrag: „Durchgeführt am/um“ (Nutzer) und „Erfasst am/um“ (Server).
 * Alle Regeln für Normalisierung, Ausgabe, Nachträglich-Kennzeichnung und Migration liegen hier,
 * damit App, REST und PDF dieselben Werte zeigen.
 */
class Feldbuch_Entry_Time {

	const STATUS_SERVER    = 'server_utc';
	const STATUS_CLIENT    = 'client_captured';
	const STATUS_DERIVED   = 'historisch_abgeleitet';
	const STATUS_UNCLEAR   = 'historisch_ungeklaert';
	const MIGRATION_OPTION = 'feldbuch_entry_time_migration';

	public static function late_days() {
		$d = (int) get_option( 'feldbuch_late_days', 3 );
		return max( 0, min( 365, $d ) );
	}

	/** Datum als Y-m-d oder leer, wenn es kein gültiges Kalenderdatum ist. */
	public static function normalize_date( $v ) {
		$v = trim( (string) $v );
		if ( ! preg_match( '/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m ) || ! checkdate( (int) $m[2], (int) $m[3], (int) $m[1] ) ) {
			return '';
		}
		return $v;
	}

	/** Uhrzeit als HH:MM oder leer. Akzeptiert auch HH:MM:SS. */
	public static function normalize_time( $v ) {
		$v = trim( (string) $v );
		if ( preg_match( '/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/', $v ) ) {
			$v = substr( $v, 0, 5 );
		}
		return preg_match( '/^([01]\d|2[0-3]):[0-5]\d$/', $v ) ? $v : '';
	}

	/** Datum und Uhrzeit als Y-m-d H:i:s (Geräte-Ortszeit) oder leer. */
	public static function normalize_datetime( $v ) {
		$v = trim( (string) $v );
		if ( ! preg_match( '/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/', $v, $m ) ) {
			return '';
		}
		if ( ! checkdate( (int) $m[2], (int) $m[3], (int) $m[1] ) || (int) $m[4] > 23 || (int) $m[5] > 59 || (int) $m[6] > 59 ) {
			return '';
		}
		return $v;
	}

	public static function today() {
		return (string) current_time( 'Y-m-d' );
	}

	public static function now_local() {
		return (string) current_time( 'mysql' );
	}

	public static function now_utc() {
		return (string) current_time( 'mysql', true );
	}

	public static function timezone() {
		return wp_timezone();
	}

	public static function timezone_label() {
		return (string) wp_timezone_string();
	}

	/**
	 * Ortszeit (Y-m-d H:i:s) in UTC umrechnen.
	 * Rückgabe: array( 'utc' => 'Y-m-d H:i:s'|null, 'status' => ok|invalid|nonexistent|ambiguous ).
	 * Bei Sommerzeit-Lücken und doppelten Stunden wird keine Präzision erfunden.
	 */
	public static function local_to_utc( $local, $tz = null ) {
		$local = trim( (string) $local );
		if ( ! preg_match( '/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/', $local, $m ) ) {
			return array( 'utc' => null, 'status' => 'invalid' );
		}
		if ( ! checkdate( (int) $m[2], (int) $m[3], (int) $m[1] ) || (int) $m[4] > 23 || (int) $m[5] > 59 || (int) $m[6] > 59 ) {
			return array( 'utc' => null, 'status' => 'invalid' );
		}
		try {
			$zone = $tz instanceof DateTimeZone ? $tz : new DateTimeZone( $tz ? (string) $tz : self::timezone_label() );
		} catch ( Exception $e ) {
			return array( 'utc' => null, 'status' => 'invalid' );
		}
		$wall_ts = gmmktime( (int) $m[4], (int) $m[5], (int) $m[6], (int) $m[2], (int) $m[3], (int) $m[1] );
		if ( false === $wall_ts ) {
			return array( 'utc' => null, 'status' => 'invalid' );
		}
		$offsets = array();
		foreach ( $zone->getTransitions( $wall_ts - 172800, $wall_ts + 172800 ) as $tr ) {
			$offsets[ (int) $tr['offset'] ] = true;
		}
		$matches = array();
		foreach ( array_keys( $offsets ) as $off ) {
			$candidate = $wall_ts - (int) $off;
			$check     = ( new DateTimeImmutable( '@' . $candidate ) )->setTimezone( $zone )->getOffset();
			if ( (int) $check === (int) $off ) {
				$matches[ $candidate ] = true;
			}
		}
		if ( count( $matches ) > 1 ) {
			return array( 'utc' => null, 'status' => 'ambiguous' );
		}
		if ( ! $matches ) {
			return array( 'utc' => null, 'status' => 'nonexistent' );
		}
		return array( 'utc' => gmdate( 'Y-m-d H:i:s', array_key_first( $matches ) ), 'status' => 'ok' );
	}

	/** UTC (Y-m-d H:i:s) in die Website-Zeitzone umrechnen. */
	public static function utc_to_local( $utc ) {
		$utc = trim( (string) $utc );
		if ( '' === $utc ) {
			return '';
		}
		try {
			$dt = new DateTime( $utc, new DateTimeZone( 'UTC' ) );
			$dt->setTimezone( self::timezone() );
			return $dt->format( 'Y-m-d H:i:s' );
		} catch ( Exception $e ) {
			return '';
		}
	}

	/** Erfassungszeitpunkt in der Website-Zeitzone; bei Altzeiten die gespeicherte Ortszeit. */
	public static function received_local( $e ) {
		$utc = isset( $e->created_utc ) ? trim( (string) $e->created_utc ) : '';
		if ( '' !== $utc ) {
			$local = self::utc_to_local( $utc );
			if ( '' !== $local ) {
				return $local;
			}
		}
		$local = isset( $e->created_at ) ? trim( (string) $e->created_at ) : '';
		if ( preg_match( '/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', $local ) && '0000-00-00 00:00:00' !== $local ) {
			return $local;
		}
		return '';
	}

	/** Erfassungszeit am Gerät (Ortszeit, ohne Zeitzonen-Umrechnung). */
	public static function captured_local( $e ) {
		$v = isset( $e->captured_at ) ? trim( (string) $e->captured_at ) : '';
		if ( ! preg_match( '/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/', $v, $m ) ) {
			return '';
		}
		if ( ! checkdate( (int) $m[2], (int) $m[3], (int) $m[1] ) || (int) $m[4] > 23 || (int) $m[5] > 59 || (int) $m[6] > 59 ) {
			return '';
		}
		return $v;
	}

	public static function captured_display( $e ) {
		$v = self::captured_local( $e );
		if ( '' === $v ) {
			return '';
		}
		return substr( $v, 8, 2 ) . '.' . substr( $v, 5, 2 ) . '.' . substr( $v, 0, 4 ) . ' ' . substr( $v, 11, 5 );
	}

	public static function time_status( $e ) {
		$s = isset( $e->time_status ) ? (string) $e->time_status : '';
		if ( in_array( $s, array( self::STATUS_SERVER, self::STATUS_CLIENT, self::STATUS_DERIVED, self::STATUS_UNCLEAR ), true ) ) {
			return $s;
		}
		return ( isset( $e->created_utc ) && '' !== trim( (string) $e->created_utc ) ) ? self::STATUS_DERIVED : self::STATUS_UNCLEAR;
	}

	/** ISO 8601 mit Offset, nur wenn der Serverzeitpunkt bekannt ist. Kein erfundener Wert für Altzeiten. */
	public static function received_iso( $e ) {
		$utc = isset( $e->created_utc ) ? trim( (string) $e->created_utc ) : '';
		if ( '' === $utc ) {
			return '';
		}
		try {
			$dt = new DateTime( $utc, new DateTimeZone( 'UTC' ) );
			$dt->setTimezone( self::timezone() );
			return $dt->format( 'c' );
		} catch ( Exception $e ) {
			return '';
		}
	}

	public static function received_display( $e ) {
		$local = self::received_local( $e );
		if ( '' === $local ) {
			return self::STATUS_UNCLEAR === self::time_status( $e ) ? 'nicht erfasst (historische Ortszeit; Zeitzone nicht eindeutig)' : 'nicht erfasst';
		}
		$out = $local;
		if ( preg_match( '/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', $local ) ) {
			$out = substr( $local, 8, 2 ) . '.' . substr( $local, 5, 2 ) . '.' . substr( $local, 0, 4 ) . ' ' . substr( $local, 11, 5 );
		}
		if ( self::STATUS_UNCLEAR === self::time_status( $e ) ) {
			$out .= ' (historische Ortszeit; Zeitzone nicht eindeutig)';
		}
		return $out;
	}

	public static function performed_display( $e ) {
		$d = self::normalize_date( $e->entry_date ?? '' );
		if ( '' === $d ) {
			return '';
		}
		$out = substr( $d, 8, 2 ) . '.' . substr( $d, 5, 2 ) . '.' . substr( $d, 0, 4 );
		$t   = self::normalize_time( $e->entry_time ?? '' );
		return $out . ( '' !== $t ? ' ' . $t . ' Uhr' : '' );
	}

	/** Mehr als $days Kalendertage zwischen Durchführung und Erfassung (Website-Zeitzone). */
	public static function is_late( $e, $days = null ) {
		$days = null === $days ? self::late_days() : max( 0, (int) $days );
		$perf = self::normalize_date( $e->entry_date ?? '' );
		$recv = self::captured_local( $e );
		if ( '' === $recv ) {
			$recv = self::received_local( $e );
		}
		if ( '' === $perf || '' === $recv ) {
			return false;
		}
		$recv_date = substr( $recv, 0, 10 );
		if ( ! self::normalize_date( $recv_date ) ) {
			return false;
		}
		$utc = new DateTimeZone( 'UTC' );
		$a   = new DateTimeImmutable( $perf . ' 00:00:00', $utc );
		$b   = new DateTimeImmutable( $recv_date . ' 00:00:00', $utc );
		$diff = (int) $a->diff( $b )->format( '%r%a' );
		return $diff > $days;
	}

	public static function late_note( $e, $days = null ) {
		$days = null === $days ? self::late_days() : max( 0, (int) $days );
		if ( ! self::is_late( $e, $days ) ) {
			return '';
		}
		return 'Nachträglich erfasst (mehr als ' . $days . ' ' . ( 1 === $days ? 'Kalendertag' : 'Kalendertage' ) . ' nach Durchführung)';
	}

	/**
	 * Migration in begrenzten Stapeln. Nur leere created_utc-Werte werden ergänzt;
	 * bereits umgerechnete oder als ungeklärt markierte Zeilen bleiben unverändert.
	 */
	public static function migrate_batch( $limit = 200 ) {
		global $wpdb;
		$opt = (array) get_option( self::MIGRATION_OPTION, array() );
		$opt = array_merge( array( 'last_id' => 0, 'done' => false, 'ok' => 0, 'unclear' => 0, 'total' => 0, 'tz' => '' ), $opt );
		if ( ! empty( $opt['done'] ) ) {
			return $opt;
		}
		if ( '' === $opt['tz'] ) {
			$opt['tz'] = self::timezone_label();
			update_option( self::MIGRATION_OPTION, $opt, false );
		}
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT id, created_at FROM ' . Feldbuch_DB::t( 'entry' ) . " WHERE id>%d AND created_utc IS NULL AND (time_status='' OR time_status IS NULL) ORDER BY id ASC LIMIT %d",
				(int) $opt['last_id'],
				(int) $limit
			)
		);
		if ( ! $rows ) {
			$opt['done'] = true;
			update_option( self::MIGRATION_OPTION, $opt, false );
			return $opt;
		}
		foreach ( $rows as $r ) {
			$opt['last_id'] = (int) $r->id;
			++$opt['total'];
			$res = self::local_to_utc( (string) $r->created_at, (string) $opt['tz'] );
			if ( 'ok' === $res['status'] && ! empty( $res['utc'] ) ) {
				$wpdb->update(
					Feldbuch_DB::t( 'entry' ),
					array( 'created_utc' => $res['utc'], 'time_status' => self::STATUS_DERIVED ),
					array( 'id' => (int) $r->id )
				);
				++$opt['ok'];
			} else {
				$wpdb->update(
					Feldbuch_DB::t( 'entry' ),
					array( 'time_status' => self::STATUS_UNCLEAR ),
					array( 'id' => (int) $r->id )
				);
				++$opt['unclear'];
			}
		}
		if ( count( $rows ) < (int) $limit ) {
			$opt['done'] = true;
		}
		update_option( self::MIGRATION_OPTION, $opt, false );
		return $opt;
	}

	public static function migrate_all( $batch = 200, $max_batches = 5 ) {
		for ( $i = 0; $i < $max_batches; $i++ ) {
			$opt = self::migrate_batch( $batch );
			if ( ! empty( $opt['done'] ) ) {
				break;
			}
		}
		return (array) get_option( self::MIGRATION_OPTION, array() );
	}

	public static function migration_report() {
		$opt = (array) get_option( self::MIGRATION_OPTION, array() );
		if ( ! $opt || 0 === (int) ( $opt['total'] ?? 0 ) ) {
			return '';
		}
		$state = ! empty( $opt['done'] ) ? 'abgeschlossen' : 'läuft';
		return sprintf(
			'Zeiten-Migration %s: %d übernommen, %d ungeklärt (von %d geprüft), Zeitzone %s.',
			$state,
			(int) ( $opt['ok'] ?? 0 ),
			(int) ( $opt['unclear'] ?? 0 ),
			(int) ( $opt['total'] ?? 0 ),
			(string) ( $opt['tz'] ?? '' )
		);
	}
}
