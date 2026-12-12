<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Zugänge (Handys, Tablets, PCs): Einrichtungsschlüssel, Token, Widerruf.
 * Ein Token wirkt nur auf REST-Aufrufe im Namespace feldbuch/v1 (Header X-Feldbuch-Token), nie im WP-Backend.
 * In der Datenbank liegt nur der SHA-256-Hash; es werden keine IP-Adressen gespeichert.
 */
class Feldbuch_Client {

	const HEADER      = 'X-Feldbuch-Token';
	const KEY_ALPHA   = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // ohne 0 O 1 I L
	const KEY_LEN     = 12;
	const KEY_TTL     = 600; // 10 Minuten
	const TOKEN_DAYS  = 365;
	const RATE_LIMIT  = 10; // Registrierungen pro Stunde und IP
	const MAX_CLIENTS = 20;
	const SCHEMES     = array( 'standard', 'kornfeld', 'nacht', 'wald-rot', 'weinrot' );
	const MODES       = array( 'normal', 'einfach' );

	/** @var object|null|false Zugang zum Token dieser Anfrage (false = noch nicht geprüft). */
	private static $current = false;

	public static function init() {
		add_filter( 'determine_current_user', array( __CLASS__, 'authenticate' ), 20 );
		add_action( 'delete_user', array( __CLASS__, 'user_deleted' ) );
	}

	public static function routes( $r, $farm ) {
		$R = 'Feldbuch_REST';
		$r( '/clients/setup-key', 'POST', array( __CLASS__, 'setup_key_rest' ), array( $R, 'perm_login' ) );
		$r( '/clients/register', 'POST', array( __CLASS__, 'register_rest' ), '__return_true' );
		$r( '/clients/self', 'POST', array( __CLASS__, 'self_rest' ), array( $R, 'perm_login' ) );
		$r( '/clients/me', 'GET', array( __CLASS__, 'me_rest' ), '__return_true' );
		$r( '/clients', 'GET', array( __CLASS__, 'list_rest' ), array( $R, 'perm_login' ) );
		$r( '/clients/(?P<id>\d+)', 'DELETE', array( __CLASS__, 'delete_rest' ), array( __CLASS__, 'perm_delete' ) );
		$r( '/me/prefs', 'GET', array( __CLASS__, 'prefs_get' ), array( $R, 'perm_login' ) );
		$r( '/me/prefs', 'POST', array( __CLASS__, 'prefs_set' ), array( $R, 'perm_login' ) );
	}

	/* ---------- Reine Hilfen ---------- */

	private static function tbl() {
		return Feldbuch_DB::t( 'client' );
	}

	public static function hash_token( $token ) {
		return hash( 'sha256', (string) $token );
	}

	/** Neuer Einrichtungsschlüssel: 12 Zeichen in Dreiergruppen, z. B. K7M-4QX-9TD-PW2. */
	public static function gen_key() {
		$max = strlen( self::KEY_ALPHA ) - 1;
		$out = '';
		for ( $i = 0; $i < self::KEY_LEN; $i++ ) {
			$out .= self::KEY_ALPHA[ random_int( 0, $max ) ];
		}
		return implode( '-', str_split( $out, 3 ) );
	}

	/** Eingabe (Groß-/Kleinschreibung, Striche, Leerzeichen egal) auf 12 Zeichen normalisieren oder ''. */
	public static function normalize_key( $key ) {
		$k = strtoupper( preg_replace( '/[^A-Za-z0-9]/', '', (string) $key ) );
		if ( self::KEY_LEN !== strlen( $k ) || strlen( $k ) !== strspn( $k, self::KEY_ALPHA ) ) {
			return '';
		}
		return $k;
	}

	public static function gen_token() {
		return bin2hex( random_bytes( 24 ) ); // 48 Zeichen
	}

	/** Plattform grob aus dem User-Agent. */
	public static function platform_from_ua( $ua ) {
		$ua = (string) $ua;
		if ( preg_match( '/iPad/i', $ua ) ) {
			return 'iPad';
		}
		if ( preg_match( '/iPhone|iPod/i', $ua ) ) {
			return 'iPhone';
		}
		if ( preg_match( '/Android/i', $ua ) ) {
			return 'Android';
		}
		if ( preg_match( '/Windows/i', $ua ) ) {
			return 'Windows';
		}
		if ( preg_match( '/Macintosh|Mac OS X/i', $ua ) ) {
			return 'Mac';
		}
		if ( preg_match( '/Linux|X11/i', $ua ) ) {
			return 'Linux';
		}
		return 'Sonstige';
	}

	private static function ua_platform() {
		return self::platform_from_ua( isset( $_SERVER['HTTP_USER_AGENT'] ) ? sanitize_text_field( wp_unslash( $_SERVER['HTTP_USER_AGENT'] ) ) : '' );
	}

	private static function clean_name( $v, $fallback ) {
		$n = trim( sanitize_text_field( (string) $v ) );
		$n = function_exists( 'mb_substr' ) ? mb_substr( $n, 0, 60 ) : substr( $n, 0, 60 );
		return '' === $n ? $fallback : $n;
	}

	/* ---------- Anmeldung per Token ---------- */

	private static function is_feldbuch_rest() {
		if ( is_admin() ) {
			return false;
		}
		$prefix = '/' . rest_get_url_prefix() . '/' . Feldbuch_REST::NS;
		$uri    = isset( $_SERVER['REQUEST_URI'] ) ? (string) wp_unslash( $_SERVER['REQUEST_URI'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
		$path   = (string) wp_parse_url( $uri, PHP_URL_PATH );
		if ( false !== strpos( $path, $prefix . '/' ) || substr( $path, -strlen( $prefix ) ) === $prefix ) {
			return true;
		}
		$route = isset( $_GET['rest_route'] ) ? (string) wp_unslash( $_GET['rest_route'] ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended,WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
		return 0 === strpos( $route, '/' . Feldbuch_REST::NS . '/' );
	}

	private static function header_token() {
		$k = 'HTTP_' . strtoupper( str_replace( '-', '_', self::HEADER ) );
		if ( empty( $_SERVER[ $k ] ) ) {
			return '';
		}
		$t = (string) wp_unslash( $_SERVER[ $k ] ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
		return ( strlen( $t ) >= 32 && strlen( $t ) <= 128 && ctype_alnum( $t ) ) ? $t : '';
	}

	/** Gültiger, nicht widerrufener Zugang zum Token oder null. */
	private static function find_by_token( $token ) {
		global $wpdb;
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . self::tbl() . ' WHERE token_hash=%s AND revoked_at IS NULL', self::hash_token( $token ) ) );
		if ( ! $row ) {
			return null;
		}
		$base = $row->last_used ? $row->last_used : substr( $row->created_at, 0, 10 );
		if ( strtotime( $base . ' UTC' ) + self::TOKEN_DAYS * DAY_IN_SECONDS < time() ) {
			return null;
		}
		return $row;
	}

	public static function authenticate( $user_id ) {
		global $wpdb, $wp_rest_auth_cookie;
		$token = self::header_token();
		if ( '' === $token || ! self::is_feldbuch_rest() ) {
			return $user_id;
		}
		$c = self::find_by_token( $token );
		if ( ! $c || ! get_userdata( (int) $c->user_id ) ) {
			self::$current = null;
			return $user_id;
		}
		$today = gmdate( 'Y-m-d' );
		if ( $c->last_used !== $today ) {
			$wpdb->update( self::tbl(), array( 'last_used' => $today ), array( 'id' => (int) $c->id ) );
			$c->last_used = $today;
		}
		self::$current       = $c;
		$wp_rest_auth_cookie = false; // Token statt Cookie: keine Nonce-Prüfung
		return (int) $c->user_id;
	}

	private static function current_client() {
		return false === self::$current ? null : self::$current;
	}

	public static function user_deleted( $user_id ) {
		global $wpdb;
		$wpdb->delete( self::tbl(), array( 'user_id' => (int) $user_id ) );
	}

	/* ---------- Rechte ---------- */

	private static function owned_farm_ids( $uid ) {
		$ids = array();
		foreach ( Feldbuch_DB::farms_of_user( $uid ) as $f ) {
			if ( 'owner' === $f->role ) {
				$ids[] = (int) $f->id;
			}
		}
		return $ids;
	}

	/** Betrieb, in dem $owner Inhaber und $member Mitglied ist (0 = keiner). */
	private static function shared_farm( $owner, $member ) {
		foreach ( self::owned_farm_ids( $owner ) as $fid ) {
			if ( null !== Feldbuch_DB::role( $fid, $member ) ) {
				return $fid;
			}
		}
		return 0;
	}

	/** Darf $uid den Zugang von $target_uid verwalten (eigener, Inhaber des Betriebs, WP-Administrator)? */
	private static function may_manage( $uid, $target_uid ) {
		return $uid === $target_uid || user_can( $uid, 'manage_options' ) || self::shared_farm( $uid, $target_uid ) > 0;
	}

	private static function setup_allowed( $uid, $target, $farm_id ) {
		$default = user_can( $uid, 'manage_options' ) || Feldbuch_DB::owned_count( $uid ) > 0;
		if ( $uid !== $target ) {
			// Für andere nur Administratoren oder Inhaber eines gemeinsamen Betriebs
			$default = $default && self::may_manage( $uid, $target );
		}
		return (bool) apply_filters( 'feldbuch_device_setup_allowed', $default, $uid, $target, $farm_id );
	}

	public static function perm_delete( $req ) {
		global $wpdb;
		if ( ! is_user_logged_in() ) {
			return false;
		}
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT user_id FROM ' . self::tbl() . ' WHERE id=%d', (int) $req['id'] ) );
		return $row ? self::may_manage( get_current_user_id(), (int) $row->user_id ) : true; // unbekannt: Callback antwortet 404
	}

	private static function count_for( $uid ) {
		global $wpdb;
		return (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM ' . self::tbl() . ' WHERE user_id=%d AND revoked_at IS NULL', $uid ) );
	}

	private static function throttle( $what ) {
		$ip  = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';
		$key = 'fb_rl_' . $what . '_' . substr( hash_hmac( 'sha256', $ip, wp_salt() ), 0, 32 );
		$n   = (int) get_transient( $key );
		if ( $n >= self::RATE_LIMIT ) {
			return new WP_Error( 'feldbuch_rate', 'Zu viele Versuche. Bitte in einer Stunde noch einmal probieren.', array( 'status' => 429 ) );
		}
		set_transient( $key, $n + 1, HOUR_IN_SECONDS );
		return true;
	}

	/* ---------- Zugang anlegen ---------- */

	/** Legt den Zugang an und gibt array( Token, Zeile ) oder WP_Error zurück. */
	private static function create_client( $uid, $name, $farm_id = 0 ) {
		global $wpdb;
		$uid     = (int) $uid;
		$farm_id = Feldbuch_Platform::farm_for_user( $uid, $farm_id );
		$max     = max( 1, (int) apply_filters( 'feldbuch_max_clients_per_user', self::MAX_CLIENTS, $uid ) );
		$platform = self::ua_platform();
		$clean    = self::clean_name( $name, $platform );
		return Feldbuch_Platform::with_lock(
			$farm_id,
			function () use ( $wpdb, $uid, $farm_id, $max, $platform, $clean ) {
				if ( self::count_for( $uid ) >= $max ) {
					return new WP_Error( 'feldbuch_client_max', 'Es sind schon ' . $max . ' Geräte verbunden. Bitte zuerst eines widerrufen.', array( 'status' => 409 ) );
				}
				if ( $farm_id > 0 && ! Feldbuch_Platform::can_add_client( $farm_id ) ) {
					return new WP_Error( 'feldbuch_limit_client', Feldbuch_Platform::client_limit_message( $farm_id ), array( 'status' => 409 ) );
				}
				$token = self::gen_token();
				$wpdb->insert(
					self::tbl(),
					array(
						'user_id'    => $uid,
						'farm_id'    => $farm_id,
						'name'       => $clean,
						'token_hash' => self::hash_token( $token ),
						'platform'   => $platform,
						'created_at' => gmdate( 'Y-m-d H:i:s' ),
						'last_used'  => gmdate( 'Y-m-d' ),
					)
				);
				$id = (int) $wpdb->insert_id;
				if ( ! $id ) {
					return new WP_Error( 'feldbuch_client_db', 'Zugang konnte nicht gespeichert werden.', array( 'status' => 500 ) );
				}
				return array(
					$token,
					array( 'id' => $id, 'farm_id' => $farm_id, 'name' => $clean, 'platform' => $platform ),
				);
			}
		);
	}

	private static function farms_out( $uid, $with_id ) {
		$out = array();
		foreach ( Feldbuch_DB::farms_of_user( $uid ) as $f ) {
			$row = array( 'name' => $f->name, 'role' => $f->role );
			if ( $with_id ) {
				$row = array( 'id' => (int) $f->id ) + $row;
			}
			$out[] = $row;
		}
		return $out;
	}

	public static function setup_key_rest( $req ) {
		$uid    = get_current_user_id();
		$target = (int) $req->get_param( 'target_user_id' );
		if ( $target <= 0 ) {
			$target = $uid;
		}
		if ( ! get_userdata( $target ) ) {
			return new WP_Error( 'feldbuch_client_user', 'Dieser Benutzer wurde nicht gefunden.', array( 'status' => 404 ) );
		}
		$requested = (int) $req->get_param( 'farm_id' );
		$farm_id   = 0;
		if ( $requested > 0 && null !== Feldbuch_DB::role( $requested, $target ) && ( $target === $uid || user_can( $uid, 'manage_options' ) || 'owner' === Feldbuch_DB::role( $requested, $uid ) ) ) {
			$farm_id = $requested;
		}
		if ( ! $farm_id ) {
			$farm_id = $target === $uid ? Feldbuch_Platform::primary_farm( $uid ) : self::shared_farm( $uid, $target );
		}
		if ( $target !== $uid && ! self::may_manage( $uid, $target ) ) {
			return new WP_Error( 'feldbuch_client_forbidden', 'Du darfst für diese Person kein Gerät einrichten.', array( 'status' => 403 ) );
		}
		if ( ! self::setup_allowed( $uid, $target, $farm_id ) ) {
			return new WP_Error( 'feldbuch_client_forbidden', 'Du darfst hier kein Gerät einrichten.', array( 'status' => 403 ) );
		}
		if ( $farm_id > 0 && ! Feldbuch_Platform::can_add_client( $farm_id ) ) {
			return new WP_Error( 'feldbuch_limit_client', Feldbuch_Platform::client_limit_message( $farm_id ), array( 'status' => 409 ) );
		}
		$app = Feldbuch_Access::app_url();
		if ( ! $app ) {
			return new WP_Error( 'feldbuch_client_page', 'Es gibt keine Seite mit dem Feldbuch-Shortcode.', array( 'status' => 409 ) );
		}
		$key = self::gen_key();
		set_transient( 'fb_sk_' . self::hash_token( self::normalize_key( $key ) ), array( 'user_id' => $target, 'by' => $uid, 'farm_id' => $farm_id ), self::KEY_TTL );
		return array(
			'key'        => $key,
			'url'        => $app,
			'expires_at' => gmdate( 'Y-m-d\TH:i:s\Z', time() + self::KEY_TTL ),
			'qr_payload' => add_query_arg( 'source', 'pwa', $app ) . '#setup=' . $key,
		);
	}

	public static function register_rest( $req ) {
		$ok = self::throttle( 'clientreg' );
		if ( is_wp_error( $ok ) ) {
			return $ok;
		}
		$bad = new WP_Error( 'feldbuch_client_key', 'Der Schlüssel ist ungültig oder abgelaufen.', array( 'status' => 400 ) );
		$key = self::normalize_key( $req->get_param( 'key' ) );
		if ( '' === $key ) {
			return $bad;
		}
		$tkey = 'fb_sk_' . self::hash_token( $key );
		$data = get_transient( $tkey );
		if ( ! is_array( $data ) || empty( $data['user_id'] ) || ! delete_transient( $tkey ) ) { // einmalig
			return $bad;
		}
		$uid  = (int) $data['user_id'];
		$user = get_userdata( $uid );
		if ( ! $user ) {
			return $bad;
		}
		$res = self::create_client( $uid, $req->get_param( 'name' ), (int) ( $data['farm_id'] ?? 0 ) );
		if ( is_wp_error( $res ) ) {
			return $res;
		}
		return array(
			'token'  => $res[0],
			'client' => $res[1],
			'user'   => array( 'name' => $user->display_name ),
			'farms'  => self::farms_out( $uid, false ),
		);
	}

	public static function self_rest( $req ) {
		$uid       = get_current_user_id();
		$requested = (int) $req->get_param( 'farm_id' );
		$farm_id   = $requested > 0 ? Feldbuch_Platform::farm_for_user( $uid, $requested ) : Feldbuch_Platform::primary_farm( $uid );
		if ( ! self::setup_allowed( $uid, $uid, $farm_id ) ) {
			return new WP_Error( 'feldbuch_client_forbidden', 'Du darfst hier kein Gerät einrichten.', array( 'status' => 403 ) );
		}
		$res = self::create_client( $uid, $req->get_param( 'name' ), $farm_id );
		if ( is_wp_error( $res ) ) {
			return $res;
		}
		return array( 'token' => $res[0], 'client' => $res[1] );
	}

	/* ---------- Liste, Widerruf, Status ---------- */

	public static function me_rest() {
		$c = self::current_client();
		if ( ! $c ) {
			return new WP_Error( 'feldbuch_client_invalid', 'Dieses Gerät ist nicht (mehr) verbunden.', array( 'status' => 401 ) );
		}
		$u = get_userdata( (int) $c->user_id );
		return array(
			'client' => array( 'id' => (int) $c->id, 'farm_id' => (int) $c->farm_id, 'name' => $c->name, 'platform' => $c->platform ),
			'user'   => array( 'id' => (int) $c->user_id, 'name' => $u ? $u->display_name : '' ),
			'farms'  => self::farms_out( (int) $c->user_id, true ),
		);
	}

	public static function list_rest( $req ) {
		global $wpdb;
		$uid  = get_current_user_id();
		$uids = array( $uid );
		$fid  = (int) $req->get_param( 'farm_id' );
		if ( $fid > 0 ) {
			if ( 'owner' !== Feldbuch_DB::role( $fid, $uid ) && ! user_can( $uid, 'manage_options' ) ) {
				return new WP_Error( 'feldbuch_client_forbidden', 'Nur Inhaber sehen die Geräte der Mitglieder.', array( 'status' => 403 ) );
			}
			foreach ( Feldbuch_DB::members( $fid ) as $m ) {
				$uids[] = (int) $m['user_id'];
			}
			$uids = array_values( array_unique( $uids ) );
		}
		$ph   = implode( ',', array_fill( 0, count( $uids ), '%d' ) );
		$sql  = 'SELECT id, user_id, farm_id, name, platform, created_at, last_used FROM ' . self::tbl() . " WHERE revoked_at IS NULL AND user_id IN ($ph)";
		$args = $uids;
		if ( $fid > 0 ) {
			$sql   .= ' AND (farm_id=%d OR farm_id=0)';
			$args[] = $fid;
		}
		$rows = $wpdb->get_results( $wpdb->prepare( $sql . ' ORDER BY id DESC', $args ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$out  = array();
		foreach ( $rows as $r ) {
			$u     = get_userdata( (int) $r->user_id );
			$out[] = array(
				'id'         => (int) $r->id,
				'farm_id'    => (int) $r->farm_id,
				'name'       => $r->name,
				'user_id'    => (int) $r->user_id,
				'user_name'  => $u ? $u->display_name : '',
				'platform'   => $r->platform,
				'created_at' => substr( $r->created_at, 0, 10 ),
				'last_used'  => $r->last_used,
				'own'        => (int) $r->user_id === $uid,
			);
		}
		return array( 'clients' => $out );
	}

	public static function delete_rest( $req ) {
		global $wpdb;
		$n = $wpdb->query( $wpdb->prepare( 'UPDATE ' . self::tbl() . ' SET revoked_at=%s WHERE id=%d AND revoked_at IS NULL', gmdate( 'Y-m-d H:i:s' ), (int) $req['id'] ) );
		if ( 1 !== (int) $n ) {
			return new WP_Error( 'feldbuch_client_gone', 'Dieser Zugang existiert nicht (mehr).', array( 'status' => 404 ) );
		}
		return array( 'ok' => true );
	}

	/* ---------- Farbschema ---------- */

	public static function prefs_get() {
		$uid    = get_current_user_id();
		$scheme = (string) get_user_meta( $uid, 'feldbuch_scheme', true );
		$mode   = (string) get_user_meta( $uid, 'feldbuch_mode', true );
		return array(
			'scheme' => in_array( $scheme, self::SCHEMES, true ) ? $scheme : 'standard',
			'mode'   => in_array( $mode, self::MODES, true ) ? $mode : 'normal',
		);
	}

	/** Beide Einstellungen einzeln oder zusammen; ungültig = 400 ohne Teiländerung. */
	public static function prefs_set( $req ) {
		$uid        = get_current_user_id();
		$has_scheme = null !== $req->get_param( 'scheme' );
		$has_mode   = null !== $req->get_param( 'mode' );
		if ( ! $has_scheme && ! $has_mode ) {
			return new WP_Error( 'feldbuch_prefs', 'Keine Einstellung angegeben.', array( 'status' => 400 ) );
		}
		$scheme = $has_scheme ? (string) $req->get_param( 'scheme' ) : null;
		$mode   = $has_mode ? (string) $req->get_param( 'mode' ) : null;
		if ( $has_scheme && ! in_array( $scheme, self::SCHEMES, true ) ) {
			return new WP_Error( 'feldbuch_scheme', 'Dieses Farbschema gibt es nicht.', array( 'status' => 400 ) );
		}
		if ( $has_mode && ! in_array( $mode, self::MODES, true ) ) {
			return new WP_Error( 'feldbuch_mode', 'Diese Darstellung gibt es nicht.', array( 'status' => 400 ) );
		}
		if ( $has_scheme ) {
			update_user_meta( $uid, 'feldbuch_scheme', $scheme );
		}
		if ( $has_mode ) {
			update_user_meta( $uid, 'feldbuch_mode', $mode );
		}
		return self::prefs_get();
	}
}
