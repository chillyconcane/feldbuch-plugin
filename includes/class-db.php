<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Datenmodell: Betrieb (farm) -> Flächen (field) -> Einträge (entry).
 * Mitgliedschaft (farm_user) trennt die Daten: Wer nicht Mitglied ist, sieht nichts.
 * Dasselbe Modell trägt die Einzelinstallation (ein Betrieb) und die Community-Installation (viele Betriebe).
 */
class Feldbuch_DB {

	const DB_VERSION = '16';

	public static function t( $name ) {
		global $wpdb;
		return $wpdb->prefix . 'feldbuch_' . $name;
	}

	public static function activate() {
		self::create_tables();
		if ( self::schema_ok() ) {
			update_option( 'feldbuch_db_version', self::DB_VERSION );
			Feldbuch_Entry_Time::migrate_all();
		}
	}

	public static function maybe_upgrade() {
		if ( get_option( 'feldbuch_db_version' ) !== self::DB_VERSION ) {
			self::create_tables();
			if ( self::schema_ok() ) {
				update_option( 'feldbuch_db_version', self::DB_VERSION );
			}
		}
		if ( get_option( 'feldbuch_db_version' ) === self::DB_VERSION ) {
			Feldbuch_Entry_Time::migrate_all();
		}
	}

	/** Schema-Schritt prüfen, bevor die DB-Version gesetzt wird. */
	private static function schema_ok() {
		global $wpdb;
		foreach ( array( 'created_utc', 'captured_at', 'time_status', 'client_uuid', 'capture_lat', 'capture_lng', 'capture_accuracy_m' ) as $col ) {
			if ( ! $wpdb->get_var( $wpdb->prepare( 'SHOW COLUMNS FROM ' . self::t( 'entry' ) . ' LIKE %s', $col ) ) ) {
				return false;
			}
		}
		if ( ! $wpdb->get_var( $wpdb->prepare( 'SHOW COLUMNS FROM ' . self::t( 'client' ) . ' LIKE %s', 'farm_id' ) ) ) {
			return false;
		}
		$idx = $wpdb->get_var( $wpdb->prepare( 'SHOW INDEX FROM ' . self::t( 'entry' ) . ' WHERE Key_name = %s', 'farm_client_uuid' ) );
		return (bool) $idx;
	}

	private static function create_tables() {
		global $wpdb;
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';
		$c = $wpdb->get_charset_collate();

		dbDelta( 'CREATE TABLE ' . self::t( 'farm' ) . " (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			uuid CHAR(36) NOT NULL DEFAULT '',
			name VARCHAR(190) NOT NULL,
			betriebsnummer VARCHAR(60) NOT NULL DEFAULT '',
			anschrift TEXT NULL,
			region VARCHAR(10) NOT NULL DEFAULT '',
			country CHAR(2) NOT NULL DEFAULT 'AT',
			bnr_key VARCHAR(60) NULL DEFAULT NULL,
			created_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY bnr_key (bnr_key)
		) $c;" );

		dbDelta( 'CREATE TABLE ' . self::t( 'farm_user' ) . " (
			farm_id BIGINT UNSIGNED NOT NULL,
			user_id BIGINT UNSIGNED NOT NULL,
			role VARCHAR(20) NOT NULL DEFAULT 'worker',
			PRIMARY KEY  (farm_id,user_id),
			KEY user_id (user_id)
		) $c;" );

		dbDelta( 'CREATE TABLE ' . self::t( 'farm_invite' ) . " (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			farm_id BIGINT UNSIGNED NOT NULL,
			token_hash CHAR(64) NOT NULL,
			role VARCHAR(20) NOT NULL DEFAULT 'worker',
			expires_at DATETIME NOT NULL,
			single_use TINYINT(1) NOT NULL DEFAULT 0,
			used_count INT UNSIGNED NOT NULL DEFAULT 0,
			created_by BIGINT UNSIGNED NOT NULL DEFAULT 0,
			created_at DATETIME NOT NULL,
			revoked_at DATETIME NULL DEFAULT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY token_hash (token_hash),
			KEY farm_id (farm_id)
		) $c;" );

		dbDelta( 'CREATE TABLE ' . self::t( 'client' ) . " (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			user_id BIGINT UNSIGNED NOT NULL,
			farm_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
			name VARCHAR(80) NOT NULL DEFAULT '',
			token_hash CHAR(64) NOT NULL,
			platform VARCHAR(20) NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			last_used DATE NULL DEFAULT NULL,
			revoked_at DATETIME NULL DEFAULT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY token_hash (token_hash),
			KEY user_id (user_id),
			KEY farm_id (farm_id)
		) $c;" );

		dbDelta( 'CREATE TABLE ' . self::t( 'field' ) . " (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			uuid CHAR(36) NOT NULL DEFAULT '',
			farm_id BIGINT UNSIGNED NOT NULL,
			name VARCHAR(190) NOT NULL,
			kind VARCHAR(30) NOT NULL DEFAULT 'schlag',
			crop VARCHAR(120) NOT NULL DEFAULT '',
			ref_nr VARCHAR(60) NOT NULL DEFAULT '',
			country CHAR(2) NOT NULL DEFAULT '',
			organic VARCHAR(10) NOT NULL DEFAULT 'konv',
			organic_since DATE NULL,
			ident_id BIGINT UNSIGNED NULL DEFAULT NULL,
			geojson LONGTEXT NULL,
			area_ha DECIMAL(10,4) NOT NULL DEFAULT 0,
			notes TEXT NULL,
			archived TINYINT(1) NOT NULL DEFAULT 0,
			origin VARCHAR(10) NOT NULL DEFAULT 'app',
			creator_uid CHAR(36) NOT NULL DEFAULT '',
			creator_name VARCHAR(190) NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			KEY farm_id (farm_id)
		) $c;" );

		dbDelta( 'CREATE TABLE ' . self::t( 'field_parcel' ) . " (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			farm_id BIGINT UNSIGNED NOT NULL,
			field_id BIGINT UNSIGNED NOT NULL,
			kg VARCHAR(10) NOT NULL DEFAULT '',
			gnr VARCHAR(30) NOT NULL DEFAULT '',
			added_at DATETIME NOT NULL,
			removed_at DATETIME NULL DEFAULT NULL,
			PRIMARY KEY  (id),
			KEY farm_kg_gnr (farm_id,kg,gnr),
			KEY field_id (field_id)
		) $c;" );

		dbDelta( 'CREATE TABLE ' . self::t( 'entry' ) . " (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			uuid CHAR(36) NOT NULL DEFAULT '',
			farm_id BIGINT UNSIGNED NOT NULL,
			field_id BIGINT UNSIGNED NOT NULL,
			user_id BIGINT UNSIGNED NOT NULL,
			type VARCHAR(30) NOT NULL,
			entry_date DATE NOT NULL,
			crop VARCHAR(120) NOT NULL DEFAULT '',
			product VARCHAR(190) NOT NULL DEFAULT '',
			reg_nr VARCHAR(60) NOT NULL DEFAULT '',
			amount_per_ha DECIMAL(12,3) NULL,
			unit VARCHAR(20) NOT NULL DEFAULT '',
			device_id BIGINT UNSIGNED NULL,
			device2_id BIGINT UNSIGNED NULL,
			hours DECIMAL(8,2) NULL,
			treated_area_ha DECIMAL(10,4) NULL,
			total_amount DECIMAL(14,3) NULL,
			reason VARCHAR(190) NOT NULL DEFAULT '',
			operator VARCHAR(120) NOT NULL DEFAULT '',
			weather VARCHAR(190) NOT NULL DEFAULT '',
			waiting_days SMALLINT NULL,
			eppo_code VARCHAR(10) NOT NULL DEFAULT '',
			bbch VARCHAR(10) NOT NULL DEFAULT '',
			entry_time VARCHAR(5) NOT NULL DEFAULT '',
			app_type VARCHAR(20) NOT NULL DEFAULT '',
			geojson LONGTEXT NULL,
			voided_at DATETIME NULL,
			voided_by VARCHAR(190) NOT NULL DEFAULT '',
			corrects_id BIGINT UNSIGNED NULL,
			superseded_by BIGINT UNSIGNED NULL,
			notes TEXT NULL,
			creator_uid CHAR(36) NOT NULL DEFAULT '',
			creator_name VARCHAR(190) NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			created_utc DATETIME NULL DEFAULT NULL,
			captured_at DATETIME NULL DEFAULT NULL,
			time_status VARCHAR(20) NOT NULL DEFAULT '',
			client_uuid CHAR(36) NULL DEFAULT NULL,
			capture_lat DECIMAL(9,6) NULL DEFAULT NULL,
			capture_lng DECIMAL(9,6) NULL DEFAULT NULL,
			capture_accuracy_m SMALLINT UNSIGNED NULL DEFAULT NULL,
			PRIMARY KEY  (id),
			KEY farm_date (farm_id,entry_date),
			KEY field_id (field_id),
			UNIQUE KEY farm_client_uuid (farm_id,client_uuid)
		) $c;" );

		dbDelta( 'CREATE TABLE ' . self::t( 'plan' ) . " (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			farm_id BIGINT UNSIGNED NOT NULL,
			field_id BIGINT UNSIGNED NOT NULL,
			plan_year SMALLINT NOT NULL,
			crop VARCHAR(120) NOT NULL DEFAULT '',
			variety VARCHAR(120) NOT NULL DEFAULT '',
			sow_date DATE NULL,
			eppo_code VARCHAR(10) NOT NULL DEFAULT '',
			harvest_date DATE NULL,
			status VARCHAR(12) NOT NULL DEFAULT 'geplant',
			notes TEXT NULL,
			created_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			KEY farm_year (farm_id,plan_year),
			KEY field_id (field_id)
		) $c;" );

		dbDelta( 'CREATE TABLE ' . self::t( 'farm_ident' ) . " (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			farm_id BIGINT UNSIGNED NOT NULL,
			country CHAR(2) NOT NULL DEFAULT '',
			kind VARCHAR(20) NOT NULL DEFAULT 'betriebsnr',
			number VARCHAR(60) NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			KEY farm_id (farm_id)
		) $c;" );

		dbDelta( 'CREATE TABLE ' . self::t( 'device' ) . " (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			uuid CHAR(36) NOT NULL DEFAULT '',
			farm_id BIGINT UNSIGNED NOT NULL,
			name VARCHAR(190) NOT NULL,
			kind VARCHAR(30) NOT NULL DEFAULT 'sonstiges',
			notes TEXT NULL,
			purchase_date DATE NULL,
			interval_months SMALLINT NULL,
			interval_ha DECIMAL(10,2) NULL,
			interval_hours DECIMAL(8,1) NULL,
			linked_id BIGINT UNSIGNED NULL,
			inspect_required TINYINT(1) NOT NULL DEFAULT 0,
			insp_date DATE NULL,
			insp_plaque VARCHAR(60) NOT NULL DEFAULT '',
			insp_valid_until DATE NULL,
			archived TINYINT(1) NOT NULL DEFAULT 0,
			creator_uid CHAR(36) NOT NULL DEFAULT '',
			creator_name VARCHAR(190) NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			KEY farm_id (farm_id)
		) $c;" );

		dbDelta( 'CREATE TABLE ' . self::t( 'maintenance' ) . " (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			uuid CHAR(36) NOT NULL DEFAULT '',
			farm_id BIGINT UNSIGNED NOT NULL,
			device_id BIGINT UNSIGNED NOT NULL,
			user_id BIGINT UNSIGNED NOT NULL,
			maint_date DATE NOT NULL,
			description TEXT NULL,
			creator_uid CHAR(36) NOT NULL DEFAULT '',
			creator_name VARCHAR(190) NOT NULL DEFAULT '',
			created_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			KEY device_id (device_id)
		) $c;" );

		dbDelta( 'CREATE TABLE ' . self::t( 'nbalance' ) . " (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			farm_id BIGINT UNSIGNED NOT NULL,
			bal_year SMALLINT NOT NULL,
			animal_n DECIMAL(12,2) NULL,
			given_n DECIMAL(12,2) NULL,
			taken_n DECIMAL(12,2) NULL,
			notes TEXT NULL,
			saved_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY farm_year (farm_id,bal_year)
		) $c;" );

		dbDelta( 'CREATE TABLE ' . self::t( 'nneed' ) . " (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			farm_id BIGINT UNSIGNED NOT NULL,
			field_id BIGINT UNSIGNED NOT NULL,
			need_year SMALLINT NOT NULL,
			need_ha DECIMAL(8,2) NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY field_year (field_id,need_year),
			KEY farm_id (farm_id)
		) $c;" );

		self::backfill_uuids();
		self::backfill_idents();
		self::backfill_client_farms();
		Feldbuch_Identity::install_id();
	}

	/** Bestehende Flächen ohne Kennung bekommen die Betriebsnummer ihres Landes (nur wenn eindeutig), sonst bleibt das Feld leer. */
	private static function backfill_idents() {
		global $wpdb;
		$fields = $wpdb->get_results( 'SELECT f.id, f.farm_id, IF(f.country=\'\', fa.country, f.country) AS cc FROM ' . self::t( 'field' ) . ' f JOIN ' . self::t( 'farm' ) . ' fa ON fa.id=f.farm_id WHERE f.ident_id IS NULL' );
		foreach ( (array) $fields as $f ) {
			$ids = $wpdb->get_col( $wpdb->prepare( 'SELECT id FROM ' . self::t( 'farm_ident' ) . " WHERE farm_id=%d AND country=%s AND kind='betriebsnr'", $f->farm_id, $f->cc ) );
			if ( 1 === count( $ids ) ) {
				$wpdb->update( self::t( 'field' ), array( 'ident_id' => (int) $ids[0] ), array( 'id' => (int) $f->id ) );
			}
		}
	}

	/** Bestehende Gerätezugänge bekommen den ersten Betrieb des Benutzers, damit die Free-Zählung eindeutig ist. */
	private static function backfill_client_farms() {
		global $wpdb;
		$rows = $wpdb->get_results( 'SELECT id,user_id FROM ' . self::t( 'client' ) . ' WHERE farm_id=0' );
		foreach ( (array) $rows as $row ) {
			$farm_id = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT farm_id FROM ' . self::t( 'farm_user' ) . ' WHERE user_id=%d ORDER BY CASE WHEN role=%s THEN 0 ELSE 1 END, farm_id LIMIT 1', (int) $row->user_id, 'owner' ) );
			if ( $farm_id ) {
				$wpdb->update( self::t( 'client' ), array( 'farm_id' => $farm_id ), array( 'id' => (int) $row->id ) );
			}
		}
	}

	/** Betriebsnummer vergleichbar machen: Großbuchstaben, ohne Leerzeichen und Trennzeichen. Leer = keine Nummer. */
	public static function bnr_key( $nr ) {
		$k = strtoupper( preg_replace( '/[\s.\-\/]+/', '', (string) $nr ) );
		return '' === $k ? null : substr( $k, 0, 60 );
	}

	/** Vorhandene Datensätze (aus älteren Versionen) bekommen nachträglich eine UUID. */
	private static function backfill_uuids() {
		global $wpdb;
		foreach ( array( 'farm', 'field', 'entry', 'device', 'maintenance' ) as $tbl ) {
			$ids = $wpdb->get_col( 'SELECT id FROM ' . self::t( $tbl ) . " WHERE uuid=''" );
			foreach ( $ids as $id ) {
				$wpdb->update( self::t( $tbl ), array( 'uuid' => Feldbuch_Identity::uuid() ), array( 'id' => (int) $id ) );
			}
		}
		// Betriebsnummer-Schlüssel für bestehende Betriebe (Doppelte bleiben ohne Schlüssel)
		$wpdb->suppress_errors( true );
		foreach ( $wpdb->get_results( 'SELECT id,betriebsnummer FROM ' . self::t( 'farm' ) . ' WHERE bnr_key IS NULL' ) as $f ) {
			$k = self::bnr_key( $f->betriebsnummer );
			if ( null !== $k ) {
				$wpdb->update( self::t( 'farm' ), array( 'bnr_key' => $k ), array( 'id' => (int) $f->id ) );
			}
		}
		$wpdb->suppress_errors( false );
		// Ersteller bei alten Einträgen/Wartungen aus der bisherigen Benutzernummer ableiten
		foreach ( array( 'entry', 'maintenance' ) as $tbl ) {
			$rows = $wpdb->get_results( 'SELECT id,user_id FROM ' . self::t( $tbl ) . " WHERE creator_uid=''" );
			foreach ( $rows as $r ) {
				$wpdb->update(
					self::t( $tbl ),
					array(
						'creator_uid'  => Feldbuch_Identity::user_uid( $r->user_id ),
						'creator_name' => Feldbuch_Identity::user_name( $r->user_id ),
					),
					array( 'id' => (int) $r->id )
				);
			}
		}
	}

	/* ---------- Betriebe ---------- */

	public static function farms_of_user( $user_id ) {
		global $wpdb;
		return $wpdb->get_results(
			$wpdb->prepare(
				'SELECT f.*, fu.role FROM ' . self::t( 'farm' ) . ' f JOIN ' . self::t( 'farm_user' ) . ' fu ON fu.farm_id=f.id WHERE fu.user_id=%d ORDER BY f.name',
				$user_id
			)
		);
	}

	/** Rolle des Users im Betrieb oder null. */
	public static function role( $farm_id, $user_id ) {
		global $wpdb;
		return $wpdb->get_var(
			$wpdb->prepare( 'SELECT role FROM ' . self::t( 'farm_user' ) . ' WHERE farm_id=%d AND user_id=%d', $farm_id, $user_id )
		);
	}

	public static function create_farm( $user_id, $name, $betriebsnummer = '', $anschrift = '' ) {
		global $wpdb;
		$key = self::bnr_key( $betriebsnummer );
		if ( null !== $key && $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . self::t( 'farm' ) . ' WHERE bnr_key=%s', $key ) ) ) {
			return new WP_Error( 'feldbuch_bnr', 'Diese Betriebsnummer ist bereits registriert. Bitte den Inhaber des Betriebs, dich als Mitglied hinzuzufügen.', array( 'status' => 409 ) );
		}
		$wpdb->insert(
			self::t( 'farm' ),
			array(
				'name'           => $name,
				'betriebsnummer' => $betriebsnummer,
				'bnr_key'        => $key,
				'anschrift'      => $anschrift,
				'uuid'           => Feldbuch_Identity::uuid(),
				'created_at'     => current_time( 'mysql' ),
			)
		);
		$id = (int) $wpdb->insert_id;
		if ( ! $id ) {
			return new WP_Error( 'feldbuch_farm', 'Betrieb konnte nicht angelegt werden (Betriebsnummer bereits vergeben?).', array( 'status' => 409 ) );
		}
		$wpdb->insert( self::t( 'farm_user' ), array( 'farm_id' => $id, 'user_id' => $user_id, 'role' => 'owner' ) );
		return $id;
	}

	/** Anzahl der Betriebe, deren Inhaber der Benutzer ist. */
	public static function owned_count( $user_id ) {
		global $wpdb;
		return (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM ' . self::t( 'farm_user' ) . " WHERE user_id=%d AND role='owner'", $user_id ) );
	}

	public static function add_member( $farm_id, $user_id, $role = 'worker' ) {
		global $wpdb;
		if ( null !== self::role( $farm_id, $user_id ) ) {
			return; // bestehende Mitglieder (auch Inhaber) werden nicht verändert
		}
		$wpdb->insert( self::t( 'farm_user' ), array( 'farm_id' => $farm_id, 'user_id' => $user_id, 'role' => $role ) );
	}

	/** Mitglieder eines Betriebs mit Rolle. */
	public static function members( $farm_id ) {
		global $wpdb;
		$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT user_id, role FROM ' . self::t( 'farm_user' ) . ' WHERE farm_id=%d', $farm_id ) );
		$out  = array();
		foreach ( $rows as $r ) {
			$u = get_userdata( (int) $r->user_id );
			if ( ! $u ) {
				continue;
			}
			$out[] = array( 'user_id' => (int) $r->user_id, 'name' => $u->display_name, 'email' => $u->user_email, 'role' => $r->role );
		}
		usort( $out, function ( $a, $b ) {
			return strcasecmp( $a['name'], $b['name'] );
		} );
		return $out;
	}

	public static function owner_count( $farm_id ) {
		global $wpdb;
		return (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM ' . self::t( 'farm_user' ) . " WHERE farm_id=%d AND role='owner'", $farm_id ) );
	}

	/** Rolle eines Mitglieds ändern. Der letzte Inhaber bleibt Inhaber. */
	public static function set_role( $farm_id, $user_id, $role ) {
		global $wpdb;
		$cur = self::role( $farm_id, $user_id );
		if ( null === $cur || ! in_array( $role, array( 'owner', 'worker', 'viewer', 'recorder' ), true ) ) {
			return new WP_Error( 'feldbuch_member', 'Mitglied oder Rolle ungültig.', array( 'status' => 400 ) );
		}
		if ( 'owner' === $cur && 'owner' !== $role && self::owner_count( $farm_id ) < 2 ) {
			return new WP_Error( 'feldbuch_last_owner', 'Der letzte Inhaber kann nicht herabgestuft werden.', array( 'status' => 409 ) );
		}
		$wpdb->update( self::t( 'farm_user' ), array( 'role' => $role ), array( 'farm_id' => $farm_id, 'user_id' => $user_id ) );
		return true;
	}

	/** Mitglied entfernen. Der letzte Inhaber bleibt. */
	public static function remove_member( $farm_id, $user_id ) {
		global $wpdb;
		$cur = self::role( $farm_id, $user_id );
		if ( null === $cur ) {
			return new WP_Error( 'feldbuch_member', 'Mitglied nicht gefunden.', array( 'status' => 404 ) );
		}
		if ( 'owner' === $cur && self::owner_count( $farm_id ) < 2 ) {
			return new WP_Error( 'feldbuch_last_owner', 'Der letzte Inhaber kann nicht entfernt werden.', array( 'status' => 409 ) );
		}
		$wpdb->delete( self::t( 'farm_user' ), array( 'farm_id' => $farm_id, 'user_id' => $user_id ) );
		return true;
	}

	/** Betrieb samt allen zugehörigen Daten endgültig löschen. */
	public static function delete_farm( $farm_id ) {
		global $wpdb;
		$farm_id = (int) $farm_id;
		foreach ( array( 'maintenance', 'nneed', 'nbalance', 'plan', 'entry', 'device', 'field_parcel', 'field', 'farm_ident', 'farm_invite', 'farm_user' ) as $tbl ) {
			$wpdb->delete( self::t( $tbl ), array( 'farm_id' => $farm_id ) );
		}
		$wpdb->delete( self::t( 'farm' ), array( 'id' => $farm_id ) );
	}

	public static function farm_counts( $farm_id ) {
		global $wpdb;
		$c = array();
		foreach ( array( 'field', 'entry', 'device', 'plan' ) as $tbl ) {
			$c[ $tbl ] = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM ' . self::t( $tbl ) . ' WHERE farm_id=%d', $farm_id ) );
		}
		return $c;
	}

	/** Anzahl der Mitglieder eines Betriebs. */
	public static function member_count( $farm_id ) {
		global $wpdb;
		return (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM ' . self::t( 'farm_user' ) . ' WHERE farm_id=%d', (int) $farm_id ) );
	}

	/** Anzahl aktiver, nicht widerrufener Gerätezugänge eines Betriebs. */
	public static function client_count( $farm_id ) {
		global $wpdb;
		return (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM ' . self::t( 'client' ) . ' WHERE farm_id=%d AND revoked_at IS NULL', (int) $farm_id ) );
	}

	/** Aktive Grundstückszuordnungen einer Fläche: array( array( 'id' =>, 'kg' =>, 'gnr' => ) ). */
	public static function parcels_of_field( $field_id ) {
		global $wpdb;
		$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT id,kg,gnr FROM ' . self::t( 'field_parcel' ) . ' WHERE field_id=%d AND removed_at IS NULL ORDER BY id', (int) $field_id ) );
		$out  = array();
		foreach ( $rows as $r ) {
			$out[] = array( 'id' => (int) $r->id, 'kg' => (string) $r->kg, 'gnr' => (string) $r->gnr );
		}
		return $out;
	}

	/** Aktive, nicht archivierte Flächen eines Betriebs mit demselben Grundstück (kg, gnr). */
	public static function fields_with_parcel( $farm_id, $kg, $gnr ) {
		global $wpdb;
		return $wpdb->get_results(
			$wpdb->prepare(
				'SELECT DISTINCT f.id, f.name FROM ' . self::t( 'field' ) . ' f JOIN ' . self::t( 'field_parcel' ) . ' fp ON fp.field_id=f.id WHERE fp.farm_id=%d AND fp.kg=%s AND fp.gnr=%s AND fp.removed_at IS NULL AND f.archived=0 ORDER BY f.name',
				(int) $farm_id,
				(string) $kg,
				(string) $gnr
			)
		);
	}

	public static function get_farm( $farm_id ) {
		global $wpdb;
		return $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . self::t( 'farm' ) . ' WHERE id=%d', $farm_id ) );
	}
}
