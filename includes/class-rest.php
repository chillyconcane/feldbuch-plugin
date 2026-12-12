<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Feldbuch_REST {

	const NS = 'feldbuch/v1';

	const TYPES = array( 'pflanzenschutz', 'pflanzenstaerkung', 'duengung', 'bewaesserung', 'bodenbearbeitung', 'beikraut', 'aussaat', 'pflanzung', 'schnitt', 'mahd', 'beweidung', 'rodung', 'bodenprobe', 'kontrolle', 'ernte', 'sonstiges' );
	const DEVICE_KINDS = array( 'traktor', 'hacke', 'striegel', 'fraese', 'bodenbearbeitung', 'spritze', 'streuer', 'mulcher', 'maehwerk', 'saemaschine', 'entlauber', 'vollernter', 'bewaesserung', 'sonstiges' );
	const APP_TYPES = array( 'spritzen', 'spruehen', 'streuen', 'giessen', 'beizen', 'sonstige' );
	const KINDS = array( 'schlag', 'ried', 'parzelle', 'grünland', 'sonstiges' );

	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'routes' ) );
	}

	public static function routes() {
		$farm = array( 'id' => array( 'validate_callback' => function ( $v ) {
			return is_numeric( $v );
		} ) );
		$r    = function ( $path, $methods, $cb, $perm, $args = array() ) {
			register_rest_route( self::NS, $path, array( 'methods' => $methods, 'callback' => $cb, 'permission_callback' => $perm, 'args' => $args ) );
		};

		$r( '/farms', 'GET', array( __CLASS__, 'farms_list' ), array( __CLASS__, 'perm_login' ) );
		$r( '/farms', 'POST', array( __CLASS__, 'farm_create' ), array( __CLASS__, 'perm_create_farm' ) );
		$r( '/farms/(?P<id>\d+)/settings', 'GET', array( __CLASS__, 'settings_get' ), array( __CLASS__, 'perm_read' ), $farm );
		$r( '/farms/(?P<id>\d+)/settings', 'POST', array( __CLASS__, 'settings_set' ), array( __CLASS__, 'perm_owner' ), $farm );
		$r( '/farms/(?P<id>\d+)/members', 'GET', array( __CLASS__, 'members_list' ), array( __CLASS__, 'perm_owner' ), $farm );
		$r( '/farms/(?P<id>\d+)/members', 'POST', array( __CLASS__, 'member_add' ), array( __CLASS__, 'perm_owner' ), $farm );
		$r( '/farms/(?P<id>\d+)/members/(?P<uid>\d+)', 'POST', array( __CLASS__, 'member_role' ), array( __CLASS__, 'perm_owner' ), $farm );
		$r( '/farms/(?P<id>\d+)/members/(?P<uid>\d+)', 'DELETE', array( __CLASS__, 'member_remove' ), array( __CLASS__, 'perm_owner' ), $farm );

		$r( '/farms/(?P<id>\d+)/fields', 'GET', array( __CLASS__, 'fields_list' ), array( __CLASS__, 'perm_read' ), $farm );
		$r( '/farms/(?P<id>\d+)/fields', 'POST', array( __CLASS__, 'field_create' ), array( __CLASS__, 'perm_write' ), $farm );
		$r( '/farms/(?P<id>\d+)/parcel', 'GET', array( __CLASS__, 'parcel_at' ), array( __CLASS__, 'perm_write' ), $farm );
		$r( '/farms/(?P<id>\d+)/fields/import', 'POST', array( __CLASS__, 'fields_import' ), array( __CLASS__, 'perm_write' ), $farm );
		$r( '/farms/(?P<id>\d+)/fields/(?P<fid>\d+)', 'POST', array( __CLASS__, 'field_update' ), array( __CLASS__, 'perm_write' ), $farm );
		$r( '/farms/(?P<id>\d+)/fields/(?P<fid>\d+)', 'DELETE', array( __CLASS__, 'field_delete' ), array( __CLASS__, 'perm_owner' ), $farm );
		$r( '/farms/(?P<id>\d+)/fields/(?P<fid>\d+)/parcels/(?P<pid>\d+)', 'DELETE', array( __CLASS__, 'field_parcel_remove' ), array( __CLASS__, 'perm_owner' ), $farm );

		$r( '/farms/(?P<id>\d+)/entries', 'GET', array( __CLASS__, 'entries_list' ), array( __CLASS__, 'perm_read' ), $farm );
		$r( '/farms/(?P<id>\d+)/entries', 'POST', array( __CLASS__, 'entries_create' ), array( __CLASS__, 'perm_entry_create' ), $farm );
		$r( '/farms/(?P<id>\d+)/entries/(?P<eid>\d+)/void', 'POST', array( __CLASS__, 'entry_void' ), array( __CLASS__, 'perm_owner' ), $farm );
		$r( '/farms/(?P<id>\d+)/entries/(?P<eid>\d+)/unvoid', 'POST', array( __CLASS__, 'entry_unvoid' ), array( __CLASS__, 'perm_owner' ), $farm );

		$r( '/farms/(?P<id>\d+)/devices', 'GET', array( __CLASS__, 'devices_list' ), array( __CLASS__, 'perm_read' ), $farm );
		$r( '/farms/(?P<id>\d+)/devices', 'POST', array( __CLASS__, 'device_create' ), array( __CLASS__, 'perm_write' ), $farm );
		$r( '/farms/(?P<id>\d+)/devices/(?P<did>\d+)', 'POST', array( __CLASS__, 'device_update' ), array( __CLASS__, 'perm_write' ), $farm );
		$r( '/farms/(?P<id>\d+)/devices/(?P<did>\d+)', 'DELETE', array( __CLASS__, 'device_delete' ), array( __CLASS__, 'perm_owner' ), $farm );
		$r( '/farms/(?P<id>\d+)/devices/(?P<did>\d+)/maintenance', 'POST', array( __CLASS__, 'maintenance_add' ), array( __CLASS__, 'perm_write' ), $farm );

		Feldbuch_Invite::routes( $r, $farm );
		Feldbuch_Client::routes( $r, $farm );
		Feldbuch_Planning::routes( $r, $farm );
		Feldbuch_Assistant::routes( $r, $farm );

		Feldbuch_Nitrogen::routes( $r, $farm );

		$r( '/farms/(?P<id>\d+)/pdf', 'GET', array( __CLASS__, 'pdf' ), array( __CLASS__, 'perm_read' ), $farm );
		$r( '/farms/(?P<id>\d+)/export', 'GET', array( __CLASS__, 'export' ), array( __CLASS__, 'perm_read' ), $farm );
	}

	/* ---------- Berechtigungen ---------- */

	public static function perm_login() {
		return is_user_logged_in();
	}

	public static function perm_create_farm() {
		if ( ! is_user_logged_in() ) {
			return false;
		}
		return current_user_can( 'manage_options' ) || (bool) get_option( 'feldbuch_allow_signup', 0 );
	}

	private static function role_for( $req ) {
		if ( ! is_user_logged_in() ) {
			return null;
		}
		return Feldbuch_DB::role( (int) ( $req->get_url_params()['id'] ?? 0 ), get_current_user_id() );
	}

	public static function perm_read( $req ) {
		return null !== self::role_for( $req );
	}

	public static function perm_write( $req ) {
		return in_array( self::role_for( $req ), array( 'owner', 'worker' ), true );
	}

	/** Neue Einträge dürfen auch Erfasser anlegen; alles andere bleibt bei perm_write. */
	public static function perm_entry_create( $req ) {
		return in_array( self::role_for( $req ), array( 'owner', 'worker', 'recorder' ), true );
	}

	public static function perm_owner( $req ) {
		return 'owner' === self::role_for( $req );
	}

	/* ---------- Betriebe ---------- */

	public static function farms_list() {
		$out = array();
		foreach ( Feldbuch_DB::farms_of_user( get_current_user_id() ) as $f ) {
			$limits = Feldbuch_Platform::limits( (int) $f->id );
			$out[]  = array(
				'id'             => (int) $f->id,
				'name'           => $f->name,
				'betriebsnummer' => $f->betriebsnummer,
				'role'           => $f->role,
				'plan'           => Feldbuch_Platform::plan( (int) $f->id ),
				'members'        => Feldbuch_Platform::user_count( (int) $f->id ),
				'clients'        => Feldbuch_Platform::client_count( (int) $f->id ),
				'seats'          => Feldbuch_Platform::seat_count( (int) $f->id ),
				'max_users'      => (int) $limits['max_users'],
				'max_clients'    => (int) $limits['max_clients'],
				'max_seats'      => (int) $limits['max_seats'],
			);
		}
		return $out;
	}

	public static function farm_create( $req ) {
		$name = sanitize_text_field( (string) $req->get_param( 'name' ) );
		if ( '' === $name ) {
			return new WP_Error( 'feldbuch_name', 'Betriebsname fehlt.', array( 'status' => 400 ) );
		}
		if ( ! current_user_can( 'manage_options' ) ) {
			$max = (int) apply_filters( 'feldbuch_max_owned_farms', (int) apply_filters( 'feldbuch_max_farms_per_user', 1 ), get_current_user_id() );
			if ( Feldbuch_DB::owned_count( get_current_user_id() ) >= $max ) {
				return new WP_Error( 'feldbuch_limit', 'Du hast bereits die erlaubte Anzahl an Betrieben angelegt.', array( 'status' => 403 ) );
			}
		}
		$id = Feldbuch_DB::create_farm(
			get_current_user_id(),
			$name,
			sanitize_text_field( (string) $req->get_param( 'betriebsnummer' ) ),
			sanitize_textarea_field( (string) $req->get_param( 'anschrift' ) )
		);
		if ( is_wp_error( $id ) ) {
			return $id;
		}
		return array( 'id' => $id );
	}

	public static function member_add( $req ) {
		$farm_id = (int) $req['id'];
		if ( ! Feldbuch_Platform::can_add_user( $farm_id ) ) {
			return new WP_Error( 'feldbuch_limit_user', Feldbuch_Platform::user_limit_message( $farm_id ), array( 'status' => 409 ) );
		}
		$email = sanitize_email( (string) $req->get_param( 'email' ) );
		$user  = $email ? get_user_by( 'email', $email ) : false;
		if ( $user ) {
			$role = in_array( (string) $req->get_param( 'role' ), array( 'worker', 'viewer', 'recorder' ), true ) ? (string) $req->get_param( 'role' ) : 'worker';
			$res  = Feldbuch_Platform::add_member( $farm_id, $user->ID, $role );
			if ( is_wp_error( $res ) ) {
				return $res;
			}
		}
		// Immer dieselbe Antwort: sie verrät nicht, ob die Adresse registriert ist.
		return array( 'ok' => true, 'message' => 'Falls zu dieser Adresse ein Konto besteht, wurde die Person hinzugefügt.' );
	}

	public static function parcel_at( $req ) {
		$res = Feldbuch_Geo::parcel( (float) $req->get_param( 'lat' ), (float) $req->get_param( 'lng' ) );
		if ( is_wp_error( $res ) ) {
			return $res;
		}
		$res['existing'] = array_map(
			function ( $f ) {
				return array( 'id' => (int) $f->id, 'name' => $f->name );
			},
			Feldbuch_DB::fields_with_parcel( (int) $req['id'], $res['kg'], $res['gnr'] )
		);
		return $res;
	}

	public static function members_list( $req ) {
		return array( 'members' => Feldbuch_DB::members( (int) $req['id'] ), 'me' => get_current_user_id() );
	}

	public static function member_role( $req ) {
		$res = Feldbuch_DB::set_role( (int) $req['id'], (int) $req['uid'], (string) $req->get_param( 'role' ) );
		return is_wp_error( $res ) ? $res : array( 'ok' => true );
	}

	public static function member_remove( $req ) {
		$res = Feldbuch_DB::remove_member( (int) $req['id'], (int) $req['uid'] );
		return is_wp_error( $res ) ? $res : array( 'ok' => true );
	}

	/** Zweistelliger Ländercode, groß; leer erlaubt wenn $allow_empty (dann gilt das Land des Betriebs). */
	public static function country( $v, $allow_empty = false ) {
		$c = strtoupper( preg_replace( '/[^A-Za-z]/', '', (string) $v ) );
		if ( 2 !== strlen( $c ) ) {
			return $allow_empty ? '' : 'AT';
		}
		return $c;
	}

	/* ---------- Flächen ---------- */

	private static function field_out( $row, $with_geo = true ) {
		return array(
			'id'       => (int) $row->id,
			'name'     => $row->name,
			'kind'     => $row->kind,
			'crop'     => $row->crop,
			'ref_nr'   => $row->ref_nr,
			'country'  => $row->country,
			'organic'  => $row->organic,
			'organic_since' => $row->organic_since,
			'ident_id' => $row->ident_id ? (int) $row->ident_id : null,
			'area_ha'  => (float) $row->area_ha,
			'notes'    => $row->notes,
			'geometry' => $with_geo && $row->geojson ? json_decode( $row->geojson, true ) : null,
		);
	}

	public static function fields_list( $req ) {
		global $wpdb;
		$rows    = $wpdb->get_results(
			$wpdb->prepare( 'SELECT * FROM ' . Feldbuch_DB::t( 'field' ) . ' WHERE farm_id=%d AND archived=0 ORDER BY name', (int) $req['id'] )
		);
		$parcels = self::parcels_by_field( (int) $req['id'] );
		$out     = array();
		foreach ( $rows as $row ) {
			$f              = self::field_out( $row );
			$f['parcels']   = $parcels[ (int) $row->id ] ?? array();
			$out[]          = $f;
		}
		return $out;
	}

	private static function field_data( $p, $require_geo, $farm_id = 0 ) {
		$name = sanitize_text_field( (string) ( $p['name'] ?? '' ) );
		if ( '' === $name ) {
			return new WP_Error( 'feldbuch_name', 'Name der Fläche fehlt.', array( 'status' => 400 ) );
		}
		$kind = in_array( $p['kind'] ?? '', self::KINDS, true ) ? $p['kind'] : 'schlag';
		$data = array(
			'name'   => $name,
			'kind'   => $kind,
			'crop'   => sanitize_text_field( (string) ( $p['crop'] ?? '' ) ),
			'ref_nr' => sanitize_text_field( (string) ( $p['ref_nr'] ?? '' ) ),
			'notes'  => sanitize_textarea_field( (string) ( $p['notes'] ?? '' ) ),
		);
		if ( isset( $p['country'] ) ) {
			$data['country'] = self::country( $p['country'], true );
		}
		if ( isset( $p['organic'] ) ) {
			$data['organic'] = in_array( $p['organic'], array( 'konv', 'umstellung', 'bio' ), true ) ? $p['organic'] : 'konv';
		}
		if ( isset( $p['organic_since'] ) ) {
			$data['organic_since'] = self::date_or_null( $p['organic_since'] );
		}
		if ( array_key_exists( 'ident_id', $p ) ) {
			global $wpdb;
			$iid = (int) $p['ident_id'];
			$ok  = $iid && $farm_id && $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . Feldbuch_DB::t( 'farm_ident' ) . ' WHERE id=%d AND farm_id=%d', $iid, $farm_id ) );
			$data['ident_id'] = $ok ? $iid : null;
		}
		if ( isset( $p['geometry'] ) && $p['geometry'] ) {
			$geo = Feldbuch_Geo::normalize( $p['geometry'] );
			if ( ! $geo ) {
				return new WP_Error( 'feldbuch_geo', 'Ungültige Geometrie (erwartet: Polygon in WGS84).', array( 'status' => 400 ) );
			}
			$data['geojson'] = wp_json_encode( $geo );
			$data['area_ha'] = Feldbuch_Geo::area_ha( $geo );
		} elseif ( $require_geo ) {
			return new WP_Error( 'feldbuch_geo', 'Bitte die Fläche auf der Karte einzeichnen.', array( 'status' => 400 ) );
		}
		return $data;
	}

	public static function field_create( $req ) {
		global $wpdb;
		$farm    = (int) $req['id'];
		$p       = $req->get_json_params() ?: $req->get_params();
		$data    = self::field_data( $p, true, $farm );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		$parcels = self::parcels_param( $p );
		$allow   = ! empty( $p['allow_duplicate'] );
		if ( $parcels && ! $allow ) {
			foreach ( $parcels as $x ) {
				$existing = Feldbuch_DB::fields_with_parcel( $farm, $x['kg'], $x['gnr'] );
				if ( $existing ) {
					return new WP_Error( 'feldbuch_parcel_dup', 'Dieses Grundstück ist schon als Fläche »' . $existing[0]->name . '« angelegt.', array( 'status' => 409 ) );
				}
			}
		}
		$data['farm_id']    = $farm;
		$data['created_at'] = current_time( 'mysql' );
		$wpdb->insert( Feldbuch_DB::t( 'field' ), Feldbuch_Identity::stamp( $data ) );
		$fid = (int) $wpdb->insert_id;
		foreach ( $parcels as $x ) {
			$wpdb->insert(
				Feldbuch_DB::t( 'field_parcel' ),
				array(
					'farm_id'  => $farm,
					'field_id' => $fid,
					'kg'       => $x['kg'],
					'gnr'      => $x['gnr'],
					'added_at' => current_time( 'mysql' ),
				)
			);
		}
		return array( 'id' => $fid, 'area_ha' => (float) $data['area_ha'], 'parcels' => $parcels );
	}

	public static function field_update( $req ) {
		global $wpdb;
		$data = self::field_data( $req->get_json_params() ?: $req->get_params(), false, (int) ( $req->get_url_params()['id'] ?? 0 ) );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		$wpdb->update( Feldbuch_DB::t( 'field' ), $data, array( 'id' => (int) $req['fid'], 'farm_id' => (int) $req['id'] ) );
		return array( 'ok' => true );
	}

	public static function field_delete( $req ) {
		global $wpdb;
		$fid  = (int) $req['fid'];
		$farm = (int) $req['id'];
		$has  = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM ' . Feldbuch_DB::t( 'entry' ) . ' WHERE field_id=%d AND farm_id=%d', $fid, $farm ) );
		if ( $has > 0 ) {
			// Dokumentation bleibt erhalten: Fläche nur archivieren.
			$wpdb->update( Feldbuch_DB::t( 'field' ), array( 'archived' => 1 ), array( 'id' => $fid, 'farm_id' => $farm ) );
			return array( 'archived' => true );
		}
		$wpdb->delete( Feldbuch_DB::t( 'field_parcel' ), array( 'field_id' => $fid, 'farm_id' => $farm ) );
		$wpdb->delete( Feldbuch_DB::t( 'field' ), array( 'id' => $fid, 'farm_id' => $farm ) );
		return array( 'deleted' => true );
	}

	/** Zuordnung eines Grundstücks zu einer Fläche beenden (Datensatz bleibt mit removed_at erhalten). */
	public static function field_parcel_remove( $req ) {
		global $wpdb;
		$ok = $wpdb->update(
			Feldbuch_DB::t( 'field_parcel' ),
			array( 'removed_at' => current_time( 'mysql' ) ),
			array(
				'id'         => (int) $req['pid'],
				'field_id'   => (int) $req['fid'],
				'farm_id'    => (int) $req['id'],
				'removed_at' => null,
			)
		);
		if ( ! $ok ) {
			return new WP_Error( 'feldbuch_parcel', 'Zuordnung nicht gefunden.', array( 'status' => 404 ) );
		}
		return array( 'ok' => true );
	}

	/** Import: Body { features: [ {name, kind?, crop?, ref_nr?, geometry}, ... ] } – vom Browser aus GeoJSON/Shapefile gebaut. */
	public static function fields_import( $req ) {
		global $wpdb;
		$p        = $req->get_json_params();
		$features = is_array( $p['features'] ?? null ) ? array_slice( $p['features'], 0, 500 ) : array();
		$ok       = 0;
		$skipped  = 0;
		foreach ( $features as $f ) {
			$data = self::field_data( is_array( $f ) ? $f : array(), true );
			if ( is_wp_error( $data ) ) {
				++$skipped;
				continue;
			}
			$data['farm_id']    = (int) $req['id'];
			$data['created_at'] = current_time( 'mysql' );
			$data['origin'] = 'import';
			$wpdb->insert( Feldbuch_DB::t( 'field' ), Feldbuch_Identity::stamp( $data ) );
			++$ok;
		}
		return array( 'imported' => $ok, 'skipped' => $skipped );
	}

	/* ---------- Einträge ---------- */

	private static function entry_filter_sql( $req, &$args ) {
		$sql    = ' WHERE e.farm_id=%d';
		$args[] = (int) $req['id'];
		$from   = (string) $req->get_param( 'from' );
		$to     = (string) $req->get_param( 'to' );
		if ( preg_match( '/^\d{4}-\d{2}-\d{2}$/', $from ) ) {
			$sql   .= ' AND e.entry_date>=%s';
			$args[] = $from;
		}
		if ( preg_match( '/^\d{4}-\d{2}-\d{2}$/', $to ) ) {
			$sql   .= ' AND e.entry_date<=%s';
			$args[] = $to;
		}
		$fid = (int) $req->get_param( 'field_id' );
		if ( $fid ) {
			$sql   .= ' AND e.field_id=%d';
			$args[] = $fid;
		}
		$type = (string) $req->get_param( 'type' );
		if ( '__psm' === $type ) {
			$sql .= " AND e.type IN ('pflanzenschutz','pflanzenstaerkung')";
		} elseif ( in_array( $type, self::TYPES, true ) ) {
			$sql   .= ' AND e.type=%s';
			$args[] = $type;
		}
		$dev = (int) $req->get_param( 'device_id' );
		if ( $dev ) {
			$sql   .= ' AND (e.device_id=%d OR e.device2_id=%d)';
			array_push( $args, $dev, $dev );
		}
		$crop = trim( (string) $req->get_param( 'crop' ) );
		if ( '' !== $crop ) {
			$sql   .= ' AND e.crop=%s';
			$args[] = $crop;
		}
		$q = trim( (string) $req->get_param( 'q' ) );
		if ( '' !== $q ) {
			global $wpdb;
			$like   = '%' . $wpdb->esc_like( $q ) . '%';
			$sql   .= ' AND (e.product LIKE %s OR e.reg_nr LIKE %s OR e.notes LIKE %s OR e.reason LIKE %s)';
			array_push( $args, $like, $like, $like, $like );
		}
		return $sql;
	}

	public static function query_entries( $req, $limit = 500 ) {
		global $wpdb;
		$args = array();
		$sql  = self::entry_filter_sql( $req, $args );
		$q    = 'SELECT e.*, f.name AS field_name, f.area_ha AS field_area, f.kind AS field_kind, f.ref_nr AS field_ref, d.name AS device_name, d2.name AS device2_name, u.display_name AS user_name, f.uuid AS field_uuid, c.uuid AS corrects_uuid, s.uuid AS superseded_uuid FROM '
			. Feldbuch_DB::t( 'entry' ) . ' e LEFT JOIN ' . Feldbuch_DB::t( 'entry' ) . ' c ON c.id=e.corrects_id LEFT JOIN ' . Feldbuch_DB::t( 'entry' ) . ' s ON s.id=e.superseded_by JOIN ' . Feldbuch_DB::t( 'field' ) . ' f ON f.id=e.field_id LEFT JOIN ' . Feldbuch_DB::t( 'device' ) . ' d ON d.id=e.device_id LEFT JOIN ' . Feldbuch_DB::t( 'device' ) . ' d2 ON d2.id=e.device2_id LEFT JOIN ' . $wpdb->users . ' u ON u.ID=e.user_id'
			. $sql . ' ORDER BY e.entry_date DESC, e.id DESC LIMIT ' . (int) $limit;
		return $wpdb->get_results( $wpdb->prepare( $q, $args ) );
	}

	public static function entries_list( $req ) {
		return array_map(
			function ( $e ) {
				return array(
					'id'            => (int) $e->id,
					'field_id'      => (int) $e->field_id,
					'field_name'    => $e->field_name,
					'type'          => $e->type,
					'entry_date'    => $e->entry_date,
					'created_at'    => $e->created_at,
					'created_utc'   => $e->created_utc,
					'captured_at'   => $e->captured_at,
					'captured_display' => Feldbuch_Entry_Time::captured_display( $e ),
					'capture_lat'   => null !== $e->capture_lat ? (float) $e->capture_lat : null,
					'capture_lng'   => null !== $e->capture_lng ? (float) $e->capture_lng : null,
					'capture_accuracy_m' => null !== $e->capture_accuracy_m ? (int) $e->capture_accuracy_m : null,
					'creator_name'  => $e->creator_name,
					'received_at'   => Feldbuch_Entry_Time::received_iso( $e ),
					'received_local' => Feldbuch_Entry_Time::received_local( $e ),
					'received_display' => Feldbuch_Entry_Time::received_display( $e ),
					'performed_display' => Feldbuch_Entry_Time::performed_display( $e ),
					'time_status'   => Feldbuch_Entry_Time::time_status( $e ),
					'nachtraeglich' => Feldbuch_Entry_Time::is_late( $e ) ? 1 : 0,
					'late_note'     => Feldbuch_Entry_Time::late_note( $e ),
					'crop'          => $e->crop,
					'product'       => $e->product,
					'reg_nr'        => $e->reg_nr,
					'amount_per_ha' => $e->amount_per_ha,
					'unit'          => $e->unit,
					'total_amount'  => $e->total_amount,
					'treated_area_ha' => $e->treated_area_ha,
					'reason'        => $e->reason,
					'operator'      => $e->operator,
					'weather'       => $e->weather,
					'waiting_days'  => $e->waiting_days,
					'notes'         => $e->notes,
					'device_id'     => (int) $e->device_id,
					'device2_id'    => (int) $e->device2_id,
					'device2_name'  => $e->device2_name,
					'device_name'   => $e->device_name,
					'hours'         => $e->hours,
					'user_name'     => $e->user_name,
					'eppo_code'     => $e->eppo_code,
					'bbch'          => $e->bbch,
					'entry_time'    => $e->entry_time,
					'app_type'      => $e->app_type,
					'voided_at'     => $e->voided_at,
					'voided_by'     => $e->voided_by,
					'corrects_id'   => $e->corrects_id ? (int) $e->corrects_id : null,
					'superseded_by' => $e->superseded_by ? (int) $e->superseded_by : null,
				);
			},
			self::query_entries( $req, 500 )
		);
	}

	private static function dec( $v ) {
		if ( null === $v || '' === $v ) {
			return null;
		}
		$v = str_replace( ',', '.', (string) $v );
		return is_numeric( $v ) ? (float) $v : null;
	}

	/** Body: { field_ids:[..], type, entry_date, product, ... } – legt je Fläche einen Eintrag an. */
	public static function entries_create( $req ) {
		global $wpdb;
		$p    = $req->get_json_params() ?: array();
		$farm = (int) $req['id'];
		$role = Feldbuch_DB::role( $farm, get_current_user_id() );
		if ( 'recorder' === $role ) {
			if ( ! empty( $p['corrects_id'] ) ) {
				return new WP_Error( 'feldbuch_entry', 'Erfasser dürfen keine Einträge berichtigen.', array( 'status' => 403 ) );
			}
			if ( '' !== trim( (string) ( $p['device_name'] ?? '' ) ) ) {
				return new WP_Error( 'feldbuch_entry', 'Erfasser dürfen keine Geräte anlegen. Bitte ein vorhandenes Gerät wählen.', array( 'status' => 403 ) );
			}
		}
		$type = in_array( $p['type'] ?? '', self::TYPES, true ) ? $p['type'] : '';
		$date = Feldbuch_Entry_Time::normalize_date( $p['entry_date'] ?? '' );
		$ids  = array_filter( array_map( 'intval', (array) ( $p['field_ids'] ?? array() ) ) );
		if ( ! $type || ! $date || ! $ids ) {
			return new WP_Error( 'feldbuch_entry', 'Typ, Datum und mindestens eine Fläche sind erforderlich.', array( 'status' => 400 ) );
		}
		$client_uuid = strtolower( sanitize_text_field( (string) ( $p['client_uuid'] ?? '' ) ) );
		if ( '' !== $client_uuid ) {
			if ( ! preg_match( '/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/', $client_uuid ) ) {
				return new WP_Error( 'feldbuch_entry', 'Die Geräte-Kennung ist ungültig.', array( 'status' => 400 ) );
			}
			if ( count( $ids ) > 1 ) {
				return new WP_Error( 'feldbuch_entry', 'Ein Warteschlangen-Eintrag gilt für genau eine Fläche.', array( 'status' => 400 ) );
			}
			if ( $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . Feldbuch_DB::t( 'entry' ) . ' WHERE farm_id=%d AND client_uuid=%s', $farm, $client_uuid ) ) ) {
				return array( 'created' => 0, 'duplicate' => true, 'warnings' => array() );
			}
		}
		$captured_raw = trim( (string) ( $p['captured_at'] ?? '' ) );
		$captured_at  = '' === $captured_raw ? null : Feldbuch_Entry_Time::normalize_datetime( $captured_raw );
		if ( '' !== $captured_raw && ( null === $captured_at || '' === $client_uuid ) ) {
			return new WP_Error( 'feldbuch_entry', 'Die Erfassungszeit am Gerät ist ungültig.', array( 'status' => 400 ) );
		}
		$capture_lat = null;
		$capture_lng = null;
		$capture_acc = null;
		if ( isset( $p['capture_lat'] ) && '' !== $p['capture_lat'] ) {
			if ( ! isset( $p['capture_lng'] ) || '' === $p['capture_lng'] ) {
				return new WP_Error( 'feldbuch_entry', 'Die Standortkoordinaten sind unvollständig.', array( 'status' => 400 ) );
			}
			$capture_lat = (float) $p['capture_lat'];
			$capture_lng = (float) $p['capture_lng'];
			if ( $capture_lat < -90 || $capture_lat > 90 || $capture_lng < -180 || $capture_lng > 180 ) {
				return new WP_Error( 'feldbuch_entry', 'Die Standortkoordinaten sind ungültig.', array( 'status' => 400 ) );
			}
			if ( isset( $p['capture_accuracy_m'] ) && '' !== $p['capture_accuracy_m'] ) {
				$capture_acc = (int) $p['capture_accuracy_m'];
				if ( $capture_acc < 0 || $capture_acc > 65535 ) {
					return new WP_Error( 'feldbuch_entry', 'Die Standortgenauigkeit ist ungültig.', array( 'status' => 400 ) );
				}
			}
		}
		if ( 'pflanzenschutz' === $type ) {
			if ( '' === trim( (string) ( $p['product'] ?? '' ) ) ) {
				return new WP_Error( 'feldbuch_entry', 'Bei Pflanzenschutz ist das Mittel anzugeben.', array( 'status' => 400 ) );
			}
			if ( '' === trim( (string) ( $p['reg_nr'] ?? '' ) ) ) {
				return new WP_Error( 'feldbuch_entry', 'Bei Pflanzenschutz ist die Zulassungsnummer (Pflanzenschutzmittelregisternummer) anzugeben.', array( 'status' => 400 ) );
			}
			if ( ! preg_match( '/^[A-Za-z0-9]{3,10}$/', trim( (string) ( $p['eppo_code'] ?? '' ) ) ) ) {
				return new WP_Error( 'feldbuch_entry', 'Bei Pflanzenschutz ist der EPPO-Code der Kultur anzugeben (3 bis 10 Zeichen, z. B. VITVI für Wein).', array( 'status' => 400 ) );
			}
		}
		$time_raw = trim( (string) ( $p['entry_time'] ?? '' ) );
		$time     = Feldbuch_Entry_Time::normalize_time( $time_raw );
		if ( '' !== $time_raw && '' === $time ) {
			return new WP_Error( 'feldbuch_entry', 'Die Uhrzeit muss im Format HH:MM angegeben werden.', array( 'status' => 400 ) );
		}
		$app_type = in_array( $p['app_type'] ?? '', self::APP_TYPES, true ) ? $p['app_type'] : '';
		$bbch     = preg_replace( '/[^0-9]/', '', (string) ( $p['bbch'] ?? '' ) );
		$old      = null;
		$old_id   = (int) ( $p['corrects_id'] ?? 0 );
		if ( $old_id ) {
			$old = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . Feldbuch_DB::t( 'entry' ) . ' WHERE id=%d AND farm_id=%d', $old_id, $farm ) );
			if ( ! $old || $old->superseded_by ) {
				return new WP_Error( 'feldbuch_entry', 'Der Eintrag, der berichtigt werden soll, wurde nicht gefunden oder ist bereits berichtigt.', array( 'status' => 400 ) );
			}
			if ( 1 !== count( $ids ) ) {
				return new WP_Error( 'feldbuch_entry', 'Eine Berichtigung gilt für genau eine Fläche.', array( 'status' => 400 ) );
			}
		}
		$per_ha   = self::dec( $p['amount_per_ha'] ?? null );
		$dev_id   = (int) ( $p['device_id'] ?? 0 );
		if ( $dev_id && ! $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . Feldbuch_DB::t( 'device' ) . ' WHERE id=%d AND farm_id=%d', $dev_id, $farm ) ) ) {
			$dev_id = 0; // fremdes Gerät ignorieren
		}
		$new_dev = sanitize_text_field( (string) ( $p['device_name'] ?? '' ) );
		if ( ! $dev_id && '' !== $new_dev ) {
			// Gerät nebenbei anlegen: nur der Name ist nötig. Spritzen bei Pflanzenschutz gelten als prüfpflichtig.
			$wpdb->insert(
				Feldbuch_DB::t( 'device' ),
				Feldbuch_Identity::stamp( array(
					'farm_id'          => $farm,
					'name'             => $new_dev,
					'kind'             => in_array( $p['device_kind'] ?? '', self::DEVICE_KINDS, true ) ? $p['device_kind'] : 'sonstiges',
					'inspect_required' => ( 'pflanzenschutz' === $type && 'spritze' === ( $p['device_kind'] ?? '' ) ) ? 1 : 0,
					'created_at'       => current_time( 'mysql' ),
				) )
			);
			$dev_id = (int) $wpdb->insert_id;
		}
		// zweites, verbundenes Gerät (z. B. Traktor zur Feldspritze): ausdrücklich gewählt, sonst die feste Verbindung des Geräts
		$dev2_id = 0;
		if ( $dev_id ) {
			if ( array_key_exists( 'device2_id', $p ) ) {
				$dev2_id = (int) self::link_ok( $p['device2_id'], $farm, $dev_id );
			} else {
				$dev2_id = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT linked_id FROM ' . Feldbuch_DB::t( 'device' ) . ' WHERE id=%d', $dev_id ) );
			}
		}
		$warnings = array();
		if ( $dev_id && 'pflanzenschutz' === $type ) {
			$dev = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . Feldbuch_DB::t( 'device' ) . ' WHERE id=%d', $dev_id ) );
			$chk = Feldbuch_Rules::inspection( $dev, self::farm_region( $farm ), $date );
			if ( 'abgelaufen' === $chk['status'] ) {
				$warnings[] = 'Die Geräteprüfung von „' . $dev->name . '“ war zum Datum des Eintrags abgelaufen (' . $chk['valid_until'] . ').';
			}
		}
		$hours_in = self::dec( $p['hours'] ?? null );
		// Betriebsstunden bei Eintrag über mehrere Flächen: auf Flächen nach Größe aufteilen
		$sum_area = 0.0;
		foreach ( $ids as $x ) {
			$sum_area += (float) $wpdb->get_var( $wpdb->prepare( 'SELECT area_ha FROM ' . Feldbuch_DB::t( 'field' ) . ' WHERE id=%d AND farm_id=%d', $x, $farm ) );
		}
		$unit_in  = sanitize_text_field( (string) ( $p['unit'] ?? '' ) );
		// Gesamtmenge nur bei echten "je ha"-Einheiten (nicht bei mm, Körner/m², GVE/ha, Schnitt)
		$summable = (bool) preg_match( '#/ha$#', $unit_in ) && 0 !== strpos( $unit_in, 'GVE' );
		$created  = 0;
		$now_local = Feldbuch_Entry_Time::now_local();
		$now_utc   = Feldbuch_Entry_Time::now_utc();
		foreach ( $ids as $fid ) {
			$field = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . Feldbuch_DB::t( 'field' ) . ' WHERE id=%d AND farm_id=%d', $fid, $farm ) );
			if ( ! $field ) {
				continue; // fremde oder unbekannte Fläche ignorieren
			}
			// behandelte Fläche: bei genau einer Fläche überschreibbar, sonst die ganze Fläche
			$area = ( 1 === count( $ids ) && null !== self::dec( $p['treated_area_ha'] ?? null ) ) ? self::dec( $p['treated_area_ha'] ) : (float) $field->area_ha;
			$ok = $wpdb->insert(
				Feldbuch_DB::t( 'entry' ),
				Feldbuch_Identity::stamp( array(
					'farm_id'         => $farm,
					'field_id'        => $fid,
					'user_id'         => get_current_user_id(),
					'type'            => $type,
					'entry_date'      => $date,
					'crop'            => sanitize_text_field( (string) ( $p['crop'] ?? $field->crop ) ),
					'product'         => sanitize_text_field( (string) ( $p['product'] ?? '' ) ),
					'reg_nr'          => sanitize_text_field( (string) ( $p['reg_nr'] ?? '' ) ),
					'amount_per_ha'   => $per_ha,
					'unit'            => $unit_in,
					'device_id'       => $dev_id ?: null,
					'device2_id'      => $dev2_id ?: null,
					'hours'           => ( null !== $hours_in ) ? ( $sum_area > 0 ? round( $hours_in * ( (float) $field->area_ha / $sum_area ), 2 ) : $hours_in ) : null,
					'treated_area_ha' => $area,
					'total_amount'    => ( null !== $per_ha && $summable ) ? round( $per_ha * $area, 3 ) : null,
					'reason'          => sanitize_text_field( (string) ( $p['reason'] ?? '' ) ),
					'operator'        => sanitize_text_field( (string) ( $p['operator'] ?? '' ) ),
					'weather'         => sanitize_text_field( (string) ( $p['weather'] ?? '' ) ),
					'waiting_days'    => isset( $p['waiting_days'] ) && is_numeric( $p['waiting_days'] ) ? (int) $p['waiting_days'] : null,
					'eppo_code'       => 'pflanzenschutz' === $type ? strtoupper( trim( (string) $p['eppo_code'] ) ) : strtoupper( substr( preg_replace( '/[^A-Za-z0-9]/', '', (string) ( $p['eppo_code'] ?? '' ) ), 0, 10 ) ),
					'bbch'            => substr( $bbch, 0, 3 ),
					'entry_time'      => $time,
					'app_type'        => $app_type,
					'geojson'         => ( 'pflanzenschutz' === $type && $field->geojson ) ? $field->geojson : null,
					'corrects_id'     => $old ? $old_id : null,
					'notes'           => sanitize_textarea_field( (string) ( $p['notes'] ?? '' ) ),
					'created_at'      => $now_local,
					'created_utc'     => $now_utc,
					'captured_at'     => $captured_at,
					'time_status'     => null === $captured_at ? Feldbuch_Entry_Time::STATUS_SERVER : Feldbuch_Entry_Time::STATUS_CLIENT,
					'client_uuid'     => '' !== $client_uuid ? $client_uuid : null,
					'capture_lat'     => $capture_lat,
					'capture_lng'     => $capture_lng,
					'capture_accuracy_m' => $capture_acc,
				) )
			);
			if ( false === $ok ) {
				if ( '' !== $client_uuid && $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . Feldbuch_DB::t( 'entry' ) . ' WHERE farm_id=%d AND client_uuid=%s', $farm, $client_uuid ) ) ) {
					return array( 'created' => 0, 'duplicate' => true, 'warnings' => array() );
				}
				return new WP_Error( 'feldbuch_entry', 'Der Eintrag konnte nicht gespeichert werden.', array( 'status' => 500 ) );
			}
			++$created;
			if ( $old && $wpdb->insert_id ) {
				// Berichtigung: der alte Eintrag bleibt erhalten, wird ausgegraut und verweist auf den neuen
				$wpdb->update(
					Feldbuch_DB::t( 'entry' ),
					array(
						'voided_at'     => current_time( 'mysql' ),
						'voided_by'     => mb_substr( Feldbuch_Identity::user_name( get_current_user_id() ), 0, 190 ),
						'superseded_by' => (int) $wpdb->insert_id,
					),
					array( 'id' => $old_id, 'farm_id' => $farm )
				);
			}
		}
		return array( 'created' => $created, 'warnings' => $warnings );
	}

	/** Einträge werden nie gelöscht (Aufbewahrungspflicht): „Löschen“ graut sie nur aus. Der Inhalt bleibt unverändert. */
	public static function entry_void( $req ) {
		global $wpdb;
		$wpdb->query(
			$wpdb->prepare(
				'UPDATE ' . Feldbuch_DB::t( 'entry' ) . ' SET voided_at=%s, voided_by=%s WHERE id=%d AND farm_id=%d AND voided_at IS NULL',
				current_time( 'mysql' ),
				mb_substr( Feldbuch_Identity::user_name( get_current_user_id() ), 0, 190 ),
				(int) $req['eid'],
				(int) $req['id']
			)
		);
		return array( 'voided' => true );
	}

	/** Blendet einen ausgegrauten Eintrag wieder ein. Berichtigte Einträge bleiben grau (der neue Eintrag gilt). */
	public static function entry_unvoid( $req ) {
		global $wpdb;
		$wpdb->query(
			$wpdb->prepare(
				'UPDATE ' . Feldbuch_DB::t( 'entry' ) . " SET voided_at=NULL, voided_by='' WHERE id=%d AND farm_id=%d AND superseded_by IS NULL",
				(int) $req['eid'],
				(int) $req['id']
			)
		);
		return array( 'voided' => false );
	}

	/* ---------- Betriebs-Einstellungen ---------- */

	public static function settings_get( $req ) {
		$farm    = Feldbuch_DB::get_farm( (int) $req['id'] );
		$regions = array();
		foreach ( Feldbuch_Rules::regions() as $code => $r ) {
			$regions[] = array( 'code' => $code, 'label' => $r['label'], 'status' => $r['status'], 'note' => $r['note'] );
		}
		return array( 'region' => $farm ? $farm->region : '', 'country' => $farm ? $farm->country : 'AT', 'regions' => $regions );
	}

	public static function settings_set( $req ) {
		global $wpdb;
		$upd = array();
		if ( null !== $req->get_param( 'region' ) ) {
			$region = (string) $req->get_param( 'region' );
			if ( '' !== $region && ! Feldbuch_Rules::region( $region ) ) {
				return new WP_Error( 'feldbuch_region', 'Unbekannte Region.', array( 'status' => 400 ) );
			}
			$upd['region'] = $region;
		}
		if ( null !== $req->get_param( 'country' ) ) {
			$upd['country'] = self::country( $req->get_param( 'country' ) );
		}
		if ( $upd ) {
			$wpdb->update( Feldbuch_DB::t( 'farm' ), $upd, array( 'id' => (int) $req['id'] ) );
		}
		return array( 'ok' => true );
	}

	/* ---------- Geräte & Wartung ---------- */

	private static function device_out( $d, $region ) {
		global $wpdb;
		$hist = $wpdb->get_results(
			$wpdb->prepare( 'SELECT id, maint_date, description FROM ' . Feldbuch_DB::t( 'maintenance' ) . ' WHERE device_id=%d ORDER BY maint_date DESC, id DESC LIMIT 10', $d->id )
		);
		$last = $hist ? $hist[0]->maint_date : null;
		$base = $last ?: substr( $d->created_at, 0, 10 );
		$use  = $wpdb->get_row(
			$wpdb->prepare( 'SELECT COALESCE(SUM(treated_area_ha),0) AS ha, COALESCE(SUM(hours),0) AS h FROM ' . Feldbuch_DB::t( 'entry' ) . ' WHERE voided_at IS NULL AND (device_id=%d OR device2_id=%d) AND entry_date>%s', $d->id, $d->id, $base )
		);
		// Wartung: Fortschritt je Kriterium (1.0 = fällig), das zuerst erreichte zählt
		$ratios = array();
		$due    = null;
		if ( $d->interval_months ) {
			$due_ts   = strtotime( $base . ' +' . (int) $d->interval_months . ' months' );
			$due      = gmdate( 'Y-m-d', $due_ts );
			$ratios[] = ( time() - strtotime( $base ) ) / max( 1, $due_ts - strtotime( $base ) );
		}
		if ( $d->interval_ha > 0 ) {
			$ratios[] = (float) $use->ha / (float) $d->interval_ha;
		}
		if ( $d->interval_hours > 0 ) {
			$ratios[] = (float) $use->h / (float) $d->interval_hours;
		}
		$max    = $ratios ? max( $ratios ) : 0;
		$status = $ratios ? ( $max >= 1 ? 'faellig' : ( $max >= 0.9 ? 'bald' : 'ok' ) ) : 'ohne';
		$insp   = Feldbuch_Rules::inspection( $d, $region );
		return array(
			'id'               => (int) $d->id,
			'name'             => $d->name,
			'kind'             => $d->kind,
			'linked_id'        => $d->linked_id ? (int) $d->linked_id : null,
			'linked_name'      => $d->linked_id ? (string) $wpdb->get_var( $wpdb->prepare( 'SELECT name FROM ' . Feldbuch_DB::t( 'device' ) . ' WHERE id=%d', $d->linked_id ) ) : '',
			'notes'            => $d->notes,
			'purchase_date'    => $d->purchase_date,
			'interval_months'  => null === $d->interval_months ? null : (int) $d->interval_months,
			'interval_ha'      => null === $d->interval_ha ? null : (float) $d->interval_ha,
			'interval_hours'   => null === $d->interval_hours ? null : (float) $d->interval_hours,
			'last_maintenance' => $last,
			'due_date'         => $due,
			'used_ha'          => round( (float) $use->ha, 2 ),
			'used_hours'       => round( (float) $use->h, 1 ),
			'maint_status'     => $status,
			'history'          => $hist,
			'inspect_required' => (bool) $d->inspect_required,
			'insp_date'        => $d->insp_date,
			'insp_plaque'      => $d->insp_plaque,
			'insp_valid_until' => $d->insp_valid_until,
			'insp'             => $insp,
		);
	}

	private static function farm_region( $farm_id ) {
		$f = Feldbuch_DB::get_farm( (int) $farm_id );
		return $f ? (string) $f->region : '';
	}

	public static function devices_list( $req ) {
		global $wpdb;
		$region = self::farm_region( $req['id'] );
		$rows   = $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . Feldbuch_DB::t( 'device' ) . ' WHERE farm_id=%d AND archived=0 ORDER BY name', (int) $req['id'] ) );
		return array_map(
			function ( $d ) use ( $region ) {
				return self::device_out( $d, $region );
			},
			$rows
		);
	}

	public static function date_or_null( $v ) {
		return ( is_string( $v ) && preg_match( '/^\d{4}-\d{2}-\d{2}$/', $v ) ) ? $v : null;
	}

	private static function device_data( $p ) {
		$name = sanitize_text_field( (string) ( $p['name'] ?? '' ) );
		if ( '' === $name ) {
			return new WP_Error( 'feldbuch_name', 'Name des Geräts fehlt.', array( 'status' => 400 ) );
		}
		$pos = function ( $v ) {
			$v = self::dec( $v );
			return ( null !== $v && $v > 0 ) ? $v : null;
		};
		$m    = $pos( $p['interval_months'] ?? null );
		$kind = in_array( $p['kind'] ?? '', self::DEVICE_KINDS, true ) ? $p['kind'] : 'sonstiges';
		return array(
			'name'             => $name,
			'kind'             => $kind,
			'notes'            => sanitize_textarea_field( (string) ( $p['notes'] ?? '' ) ),
			'purchase_date'    => self::date_or_null( $p['purchase_date'] ?? null ),
			'interval_months'  => null === $m ? null : (int) round( $m ),
			'interval_ha'      => $pos( $p['interval_ha'] ?? null ),
			'interval_hours'   => $pos( $p['interval_hours'] ?? null ),
			'inspect_required' => ! empty( $p['inspect_required'] ) ? 1 : 0,
			'insp_date'        => self::date_or_null( $p['insp_date'] ?? null ),
			'insp_plaque'      => sanitize_text_field( (string) ( $p['insp_plaque'] ?? '' ) ),
			'insp_valid_until' => self::date_or_null( $p['insp_valid_until'] ?? null ),
		);
	}

	/** Fest verbundenes Gerät (z. B. Traktor): muss zum selben Betrieb gehören und darf nicht das Gerät selbst sein. */
	private static function link_ok( $lid, $farm, $self ) {
		global $wpdb;
		$lid = (int) $lid;
		if ( ! $lid || $lid === (int) $self ) {
			return null;
		}
		return $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . Feldbuch_DB::t( 'device' ) . ' WHERE id=%d AND farm_id=%d', $lid, $farm ) ) ? $lid : null;
	}

	public static function device_create( $req ) {
		global $wpdb;
		$data = self::device_data( $req->get_json_params() ?: array() );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		$data['farm_id']    = (int) $req['id'];
		$data['created_at'] = current_time( 'mysql' );
		$wpdb->insert( Feldbuch_DB::t( 'device' ), Feldbuch_Identity::stamp( $data ) );
		return array( 'id' => (int) $wpdb->insert_id );
	}

	public static function device_update( $req ) {
		global $wpdb;
		$data = self::device_data( $req->get_json_params() ?: array() );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		$data['linked_id'] = self::link_ok( ( $req->get_json_params() ?: array() )['linked_id'] ?? 0, (int) $req['id'], (int) $req['did'] );
		$wpdb->update( Feldbuch_DB::t( 'device' ), $data, array( 'id' => (int) $req['did'], 'farm_id' => (int) $req['id'] ) );
		return array( 'ok' => true );
	}

	public static function device_delete( $req ) {
		global $wpdb;
		// Einträge verweisen auf das Gerät: nur archivieren.
		$wpdb->update( Feldbuch_DB::t( 'device' ), array( 'archived' => 1 ), array( 'id' => (int) $req['did'], 'farm_id' => (int) $req['id'] ) );
		return array( 'archived' => true );
	}

	public static function maintenance_add( $req ) {
		global $wpdb;
		$p    = $req->get_json_params() ?: array();
		$date = self::date_or_null( $p['maint_date'] ?? null );
		$dev  = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . Feldbuch_DB::t( 'device' ) . ' WHERE id=%d AND farm_id=%d', (int) $req['did'], (int) $req['id'] ) );
		if ( ! $dev || ! $date ) {
			return new WP_Error( 'feldbuch_maint', 'Gerät oder Datum ungültig.', array( 'status' => 400 ) );
		}
		$wpdb->insert(
			Feldbuch_DB::t( 'maintenance' ),
			Feldbuch_Identity::stamp( array(
				'farm_id'     => (int) $req['id'],
				'device_id'   => $dev,
				'user_id'     => get_current_user_id(),
				'maint_date'  => $date,
				'description' => sanitize_textarea_field( (string) ( $p['description'] ?? '' ) ),
				'created_at'  => current_time( 'mysql' ),
			) )
		);
		return array( 'ok' => true );
	}

	/* ---------- Grundstücke (KG/GNR) ---------- */

	/** Grundstücke je Fläche (aktiv) eines Betriebs: field_id => array( array( 'kg', 'gnr' ) ). */
	private static function parcels_by_field( $farm_id ) {
		global $wpdb;
		$rows = $wpdb->get_results( $wpdb->prepare( 'SELECT field_id,kg,gnr FROM ' . Feldbuch_DB::t( 'field_parcel' ) . ' WHERE farm_id=%d AND removed_at IS NULL ORDER BY id', (int) $farm_id ) );
		$out  = array();
		foreach ( $rows as $r ) {
			$out[ (int) $r->field_id ][] = array( 'kg' => (string) $r->kg, 'gnr' => (string) $r->gnr );
		}
		return $out;
	}

	/** Prüft und bereinigt die Grundstücksliste aus dem Request (max. 20). */
	private static function parcels_param( $p ) {
		$out = array();
		foreach ( (array) ( $p['parcels'] ?? array() ) as $x ) {
			if ( ! is_array( $x ) ) {
				continue;
			}
			$kg  = substr( sanitize_text_field( (string) ( $x['kg'] ?? '' ) ), 0, 10 );
			$gnr = substr( sanitize_text_field( (string) ( $x['gnr'] ?? '' ) ), 0, 30 );
			if ( '' === $kg && '' === $gnr ) {
				continue;
			}
			$out[ $kg . '|' . $gnr ] = array( 'kg' => $kg, 'gnr' => $gnr );
		}
		return array_slice( array_values( $out ), 0, 20 );
	}

	/** Grundstücke an Einträge hängen (für PDF und Export). */
	private static function attach_parcels( $entries, $farm_id ) {
		$map = self::parcels_by_field( $farm_id );
		foreach ( $entries as $e ) {
			$e->field_parcels = $map[ (int) $e->field_id ] ?? array();
		}
		return $entries;
	}

	/** Flächenübersicht für den JSON-Export. */
	private static function fields_overview( $farm_id ) {
		global $wpdb;
		$parcels = self::parcels_by_field( $farm_id );
		$rows    = $wpdb->get_results( $wpdb->prepare( 'SELECT id,uuid,name,ref_nr,area_ha FROM ' . Feldbuch_DB::t( 'field' ) . ' WHERE farm_id=%d AND archived=0 ORDER BY name', (int) $farm_id ) );
		$out     = array();
		foreach ( $rows as $f ) {
			$ps    = $parcels[ (int) $f->id ] ?? array();
			$out[] = array(
				'id'                   => $f->uuid,
				'name'                 => $f->name,
				'flaeche_ha'           => (float) $f->area_ha,
				'schlag_feldstuecksnr' => $f->ref_nr,
				'kg'                   => array_column( $ps, 'kg' ),
				'gnr'                  => array_column( $ps, 'gnr' ),
			);
		}
		return $out;
	}

	/* ---------- PDF ---------- */

	public static function pdf( $req ) {
		$farm    = Feldbuch_DB::get_farm( (int) $req['id'] );
		$entries = self::attach_parcels( self::query_entries( $req, 5000 ), (int) $req['id'] );
		Feldbuch_PDF::render_report( $farm, $entries, (string) $req->get_param( 'from' ), (string) $req->get_param( 'to' ) );
		exit;
	}

	/** Eine Exportzeile; CSV und JSON nutzen dieselben Felder. */
	private static function export_row( $e ) {
		$c = $e->geojson ? Feldbuch_Geo::center( $e->geojson ) : null;
		return array(
			'id'                    => $e->uuid,
			'status'                => $e->superseded_by ? 'berichtigt' : ( $e->voided_at ? 'storniert' : 'aktiv' ),
			'berichtigung_zu'       => $e->corrects_uuid ?: '',
			'berichtigt_durch'      => $e->superseded_uuid ?: '',
			'datum'                 => $e->entry_date,
			'uhrzeit'               => $e->entry_time,
			'taetigkeit'            => Feldbuch_PDF::type_label( $e->type ),
			'flaeche'               => $e->field_name,
			'flaeche_nr'            => $e->field_ref,
			'kg'                    => implode( '; ', array_column( $e->field_parcels, 'kg' ) ),
			'gnr'                   => implode( '; ', array_column( $e->field_parcels, 'gnr' ) ),
			'schlag_feldstuecksnr'  => $e->field_ref,
			'flaeche_id'            => $e->field_uuid,
			'flaeche_ha'            => null !== $e->field_area ? (float) $e->field_area : '',
			'lage_lat'              => $c ? $c[0] : '',
			'lage_lng'              => $c ? $c[1] : '',
			'kultur'                => $e->crop,
			'eppo_code'             => $e->eppo_code,
			'bbch'                  => $e->bbch,
			'mittel'                => $e->product,
			'zulassungsnr'          => $e->reg_nr,
			'anwendungsart'         => $e->app_type,
			'menge_je_ha'           => null !== $e->amount_per_ha ? (float) $e->amount_per_ha : '',
			'einheit'               => $e->unit,
			'behandelte_flaeche_ha' => null !== $e->treated_area_ha ? (float) $e->treated_area_ha : '',
			'gesamtmenge'           => null !== $e->total_amount ? (float) $e->total_amount : '',
			'wartefrist_tage'       => null !== $e->waiting_days ? (int) $e->waiting_days : '',
			'grund'                 => $e->reason,
			'anwender'              => $e->operator ?: $e->user_name,
			'witterung'             => $e->weather,
			'geraet'                => (string) $e->device_name,
			'geraet_verbunden'      => (string) $e->device2_name,
			'betriebsstunden'       => null !== $e->hours ? (float) $e->hours : '',
			'bemerkung'             => $e->notes,
			'erfasst_am'            => $e->created_at,
			'erfasst_von'           => $e->creator_name ?: $e->user_name,
			'storniert_am'          => (string) $e->voided_at,
			'storniert_von'         => $e->voided_by,
			'erfasst_am_iso'        => Feldbuch_Entry_Time::received_iso( $e ),
			'durchgefuehrt_am'      => $e->entry_date,
			'durchgefuehrt_um'      => $e->entry_time,
			'nachtraeglich'         => Feldbuch_Entry_Time::is_late( $e ) ? 1 : 0,
			'zeitstatus'            => Feldbuch_Entry_Time::time_status( $e ),
			'received_at'           => Feldbuch_Entry_Time::received_iso( $e ),
			'am_geraet_erfasst'     => (string) $e->captured_at,
		);
	}

	/** Strukturierter Export (CSV oder JSON) der Einträge, maschinenlesbar. Gleiche Filter wie das PDF. */
	public static function export( $req ) {
		$farm = Feldbuch_DB::get_farm( (int) $req['id'] );
		$json = 'json' === (string) $req->get_param( 'format' );
		$rows = self::attach_parcels( array_reverse( self::query_entries( $req, 100000 ) ), (int) $req['id'] );
		$head = array( 'id', 'status', 'berichtigung_zu', 'berichtigt_durch', 'datum', 'uhrzeit', 'taetigkeit', 'flaeche', 'flaeche_nr', 'kg', 'gnr', 'schlag_feldstuecksnr', 'flaeche_id', 'flaeche_ha', 'lage_lat', 'lage_lng', 'kultur', 'eppo_code', 'bbch', 'mittel', 'zulassungsnr', 'anwendungsart', 'menge_je_ha', 'einheit', 'behandelte_flaeche_ha', 'gesamtmenge', 'wartefrist_tage', 'grund', 'anwender', 'witterung', 'geraet', 'geraet_verbunden', 'betriebsstunden', 'bemerkung', 'erfasst_am', 'erfasst_von', 'storniert_am', 'storniert_von', 'erfasst_am_iso', 'durchgefuehrt_am', 'durchgefuehrt_um', 'nachtraeglich', 'zeitstatus', 'received_at', 'am_geraet_erfasst' );
		$out  = array();
		foreach ( $rows as $e ) {
			$out[] = self::export_row( $e );
		}
		nocache_headers();
		$name = 'agridoc-aufzeichnungen-' . gmdate( 'Y-m-d' );
		if ( $json ) {
			// Im JSON zusätzlich die Flächengeometrie (GeoJSON) bei Pflanzenschutz-Einträgen
			foreach ( $out as $i => $o ) {
				$o['geometrie'] = $rows[ $i ]->geojson ? json_decode( $rows[ $i ]->geojson, true ) : null;
				$o['kg']        = array_column( $rows[ $i ]->field_parcels, 'kg' );
				$o['gnr']       = array_column( $rows[ $i ]->field_parcels, 'gnr' );
				$o['capture_lat'] = null !== $rows[ $i ]->capture_lat ? (float) $rows[ $i ]->capture_lat : null;
				$o['capture_lng'] = null !== $rows[ $i ]->capture_lng ? (float) $rows[ $i ]->capture_lng : null;
				$o['capture_accuracy_m'] = null !== $rows[ $i ]->capture_accuracy_m ? (int) $rows[ $i ]->capture_accuracy_m : null;
				$o['erfassung_lat'] = $o['capture_lat'];
				$o['erfassung_lng'] = $o['capture_lng'];
				$o['erfassung_genauigkeit_m'] = $o['capture_accuracy_m'];
				$out[ $i ]      = $o;
			}
			header( 'Content-Type: application/json; charset=utf-8' );
			header( 'Content-Disposition: attachment; filename="' . $name . '.json"' );
			echo wp_json_encode(
				array(
					'format'      => 'agridoc-aufzeichnungen',
					'version'     => 1,
					'exportiert'  => gmdate( 'c' ),
					'betrieb'     => $farm ? array( 'name' => $farm->name, 'betriebsnummer' => $farm->betriebsnummer, 'id' => $farm->uuid ) : null,
					'flaechen'    => self::fields_overview( (int) $req['id'] ),
					'eintraege'   => $out,
				),
				JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT
			);
			exit;
		}
		header( 'Content-Type: text/csv; charset=utf-8' );
		header( 'Content-Disposition: attachment; filename="' . $name . '.csv"' );
		$fh = fopen( 'php://output', 'w' );
		fwrite( $fh, "\xEF\xBB\xBF" ); // BOM, damit Excel UTF-8 erkennt
		fputcsv( $fh, $head, ';' );
		foreach ( $out as $o ) {
			fputcsv( $fh, array_map( function ( $v ) {
				if ( is_float( $v ) ) {
					return str_replace( '.', ',', (string) $v );
				}
				// Schutz vor Formel-Einschleusung in Tabellenprogrammen
				return ( is_string( $v ) && '' !== $v && false !== strpos( "=+@\t\r", $v[0] ) ) ? "'" . $v : $v;
			}, array_values( $o ) ), ';' );
		}
		fclose( $fh );
		exit;
	}
}
