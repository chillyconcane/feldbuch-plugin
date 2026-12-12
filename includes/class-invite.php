<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Einladung per QR-Code oder Link: Inhaber erstellen, die Person tritt bei (mit Konto oder neuem Konto).
 * Der Token steht nur beim Erstellen im Klartext zur Verfügung, in der Datenbank liegt nur der Hash.
 */
class Feldbuch_Invite {

	const MAX_DAYS     = 3;
	const RATE_LIMIT   = 10; // Versuche pro Stunde (Benutzer bzw. IP)
	const PARAM        = 'fb_join';
	const MIN_PASSWORD = 10;

	public static function routes( $r, $farm ) {
		$R = 'Feldbuch_REST';
		$r( '/farms/(?P<id>\d+)/invites', 'GET', array( __CLASS__, 'list_rest' ), array( $R, 'perm_owner' ), $farm );
		$r( '/farms/(?P<id>\d+)/invites', 'POST', array( __CLASS__, 'create_rest' ), array( $R, 'perm_owner' ), $farm );
		$r( '/farms/(?P<id>\d+)/invites/(?P<iid>\d+)', 'DELETE', array( __CLASS__, 'revoke_rest' ), array( $R, 'perm_owner' ), $farm );
		$tok = array( 'token' => array( 'validate_callback' => array( __CLASS__, 'valid_token_format' ) ) );
		$r( '/invites/(?P<token>[A-Za-z0-9]+)', 'GET', array( __CLASS__, 'info_rest' ), '__return_true', $tok );
		$r( '/invites/(?P<token>[A-Za-z0-9]+)/accept', 'POST', array( __CLASS__, 'accept_rest' ), array( $R, 'perm_login' ), $tok );
		$r( '/invites/(?P<token>[A-Za-z0-9]+)/register', 'POST', array( __CLASS__, 'register_rest' ), '__return_true', $tok );
	}

	public static function valid_token_format( $v ) {
		return is_string( $v ) && 32 === strlen( $v ) && ctype_alnum( $v );
	}

	private static function tbl() {
		return Feldbuch_DB::t( 'farm_invite' );
	}

	private static function hash( $token ) {
		return hash( 'sha256', (string) $token );
	}

	private static function bad() {
		return new WP_Error( 'feldbuch_invite', 'Diese Einladung ist ungültig oder abgelaufen.', array( 'status' => 404 ) );
	}

	/* ---------- Inhaber ---------- */

	public static function create_rest( $req ) {
		global $wpdb;
		$farm_id = (int) $req['id'];
		$role    = (string) $req->get_param( 'role' );
		$allowed = array( 'worker', 'viewer', 'recorder' );
		if ( apply_filters( 'feldbuch_allow_multiple_owners', false, $farm_id ) ) {
			$allowed[] = 'owner';
		}
		if ( ! in_array( $role, $allowed, true ) ) {
			return new WP_Error( 'feldbuch_invite_role', 'Einladen kannst du als Erfasser, Mitarbeiter oder „Nur lesen“.', array( 'status' => 400 ) );
		}
		$days = null === $req->get_param( 'days' ) ? self::MAX_DAYS : (int) $req->get_param( 'days' );
		if ( $days < 1 || $days > self::MAX_DAYS ) {
			return new WP_Error( 'feldbuch_invite_days', 'Eine Einladung gilt höchstens ' . self::MAX_DAYS . ' Tage.', array( 'status' => 400 ) );
		}
		if ( ! Feldbuch_Platform::can_add_user( $farm_id ) ) {
			return new WP_Error( 'feldbuch_limit_user', Feldbuch_Platform::user_limit_message( $farm_id ), array( 'status' => 409 ) );
		}
		$app = Feldbuch_Access::app_url();
		if ( ! $app ) {
			return new WP_Error( 'feldbuch_invite_page', 'Es gibt keine Seite mit dem Feldbuch-Shortcode.', array( 'status' => 409 ) );
		}
		self::cleanup();
		$token  = bin2hex( random_bytes( 16 ) );
		$now    = current_time( 'timestamp', true );
		$expiry = gmdate( 'Y-m-d H:i:s', $now + $days * DAY_IN_SECONDS );
		$wpdb->insert(
			self::tbl(),
			array(
				'farm_id'    => $farm_id,
				'token_hash' => self::hash( $token ),
				'role'       => $role,
				'expires_at' => $expiry,
				'single_use' => $req->get_param( 'single_use' ) ? 1 : 0,
				'used_count' => 0,
				'created_by' => get_current_user_id(),
				'created_at' => gmdate( 'Y-m-d H:i:s', $now ),
			)
		);
		$id = (int) $wpdb->insert_id;
		if ( ! $id ) {
			return new WP_Error( 'feldbuch_invite_db', 'Einladung konnte nicht gespeichert werden.', array( 'status' => 500 ) );
		}
		return array(
			'id'         => $id,
			'url'        => add_query_arg( self::PARAM, $token, $app ),
			'role'       => $role,
			'expires_at' => $expiry . 'Z',
		);
	}

	public static function list_rest( $req ) {
		global $wpdb;
		self::cleanup();
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT id, role, expires_at, single_use, used_count FROM ' . self::tbl() . ' WHERE farm_id=%d AND revoked_at IS NULL AND expires_at>%s AND NOT (single_use=1 AND used_count>0) ORDER BY id DESC',
				(int) $req['id'],
				gmdate( 'Y-m-d H:i:s' )
			)
		);
		$out  = array();
		foreach ( $rows as $r ) {
			$out[] = array(
				'id'         => (int) $r->id,
				'role'       => $r->role,
				'expires_at' => $r->expires_at . 'Z',
				'single_use' => (bool) $r->single_use,
				'used_count' => (int) $r->used_count,
			);
		}
		return array( 'invites' => $out );
	}

	public static function revoke_rest( $req ) {
		global $wpdb;
		$wpdb->query(
			$wpdb->prepare(
				'UPDATE ' . self::tbl() . ' SET revoked_at=%s WHERE id=%d AND farm_id=%d AND revoked_at IS NULL',
				gmdate( 'Y-m-d H:i:s' ),
				(int) $req['iid'],
				(int) $req['id']
			)
		);
		return array( 'ok' => true );
	}

	/** Alte Einladungen (abgelaufen oder widerrufen) entfernen, ohne Cron. */
	private static function cleanup() {
		global $wpdb;
		$wpdb->query( $wpdb->prepare( 'DELETE FROM ' . self::tbl() . ' WHERE expires_at<%s', gmdate( 'Y-m-d H:i:s', time() - 7 * DAY_IN_SECONDS ) ) );
	}

	/* ---------- Eingeladene Person ---------- */

	/** Gültige Einladung zum Token oder null. */
	private static function find( $token ) {
		global $wpdb;
		return $wpdb->get_row(
			$wpdb->prepare(
				'SELECT * FROM ' . self::tbl() . ' WHERE token_hash=%s AND revoked_at IS NULL AND expires_at>%s AND NOT (single_use=1 AND used_count>0)',
				self::hash( $token ),
				gmdate( 'Y-m-d H:i:s' )
			)
		);
	}

	/** Versuche je Stunde begrenzen (angemeldet: je Benutzer, sonst je IP). */
	private static function throttle( $what ) {
		$who = is_user_logged_in() ? 'u' . get_current_user_id() : 'i' . ( isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '' );
		$key = 'fb_rl_' . $what . '_' . md5( $who );
		$n   = (int) get_transient( $key );
		if ( $n >= self::RATE_LIMIT ) {
			return new WP_Error( 'feldbuch_rate', 'Zu viele Versuche. Bitte in einer Stunde noch einmal probieren.', array( 'status' => 429 ) );
		}
		set_transient( $key, $n + 1, HOUR_IN_SECONDS );
		return true;
	}

	public static function info_rest( $req ) {
		$inv = self::find( (string) $req['token'] );
		if ( ! $inv ) {
			return self::bad();
		}
		$farm = Feldbuch_DB::get_farm( (int) $inv->farm_id );
		if ( ! $farm ) {
			return self::bad();
		}
		$uid = get_current_user_id();
		return array(
			'farm'   => $farm->name,
			'role'   => $inv->role,
			'member' => $uid ? null !== Feldbuch_DB::role( (int) $inv->farm_id, $uid ) : false,
			'login'  => wp_login_url( add_query_arg( self::PARAM, (string) $req['token'], Feldbuch_Access::app_url() ) ),
		);
	}

	public static function accept_rest( $req ) {
		global $wpdb;
		$ok = self::throttle( 'accept' );
		if ( is_wp_error( $ok ) ) {
			return $ok;
		}
		$inv = self::find( (string) $req['token'] );
		if ( ! $inv ) {
			return self::bad();
		}
		$uid  = get_current_user_id();
		$farm = (int) $inv->farm_id;
		return Feldbuch_Platform::with_lock(
			$farm,
			function () use ( $wpdb, $inv, $uid, $farm ) {
				if ( null !== Feldbuch_DB::role( $farm, $uid ) ) {
					return array( 'ok' => true, 'already' => true, 'farm_id' => $farm );
				}
				if ( ! Feldbuch_Platform::can_add_user( $farm ) ) {
					return new WP_Error( 'feldbuch_limit_user', Feldbuch_Platform::user_limit_message( $farm ), array( 'status' => 409 ) );
				}
				// Nutzung atomar zählen: Einmal-Einladungen gehen nur genau einmal.
				$n = $wpdb->query(
					$wpdb->prepare(
						'UPDATE ' . self::tbl() . ' SET used_count=used_count+1 WHERE id=%d AND revoked_at IS NULL AND expires_at>%s AND (single_use=0 OR used_count=0)',
						(int) $inv->id,
						gmdate( 'Y-m-d H:i:s' )
					)
				);
				if ( 1 !== (int) $n ) {
					return self::bad();
				}
				$role = in_array( $inv->role, array( 'worker', 'viewer', 'owner', 'recorder' ), true ) ? $inv->role : 'viewer';
				Feldbuch_DB::add_member( $farm, $uid, $role );
				if ( 'recorder' === $role && '' === (string) get_user_meta( $uid, 'feldbuch_mode', true ) ) {
					update_user_meta( $uid, 'feldbuch_mode', 'einfach' );
				}
				return array( 'ok' => true, 'already' => false, 'farm_id' => $farm );
			}
		);
	}

	/** Neues Konto nur mit gültiger Einladung. Die allgemeine WordPress-Registrierung bleibt aus. */
	public static function register_rest( $req ) {
		if ( is_user_logged_in() ) {
			return new WP_Error( 'feldbuch_register', 'Du bist bereits angemeldet.', array( 'status' => 400 ) );
		}
		$ok = self::throttle( 'register' );
		if ( is_wp_error( $ok ) ) {
			return $ok;
		}
		if ( ! self::find( (string) $req['token'] ) ) {
			return self::bad();
		}
		$name  = sanitize_text_field( (string) $req->get_param( 'name' ) );
		$email = sanitize_email( (string) $req->get_param( 'email' ) );
		$pass  = (string) $req->get_param( 'password' );
		if ( '' === $name || ! is_email( $email ) ) {
			return new WP_Error( 'feldbuch_register', 'Bitte Name und eine gültige E-Mail-Adresse angeben.', array( 'status' => 400 ) );
		}
		if ( strlen( $pass ) < self::MIN_PASSWORD ) {
			return new WP_Error( 'feldbuch_register', 'Das Passwort braucht mindestens ' . self::MIN_PASSWORD . ' Zeichen.', array( 'status' => 400 ) );
		}
		if ( email_exists( $email ) ) {
			return new WP_Error( 'feldbuch_register_exists', 'Zu dieser E-Mail-Adresse gibt es schon ein Konto. Bitte melde dich an.', array( 'status' => 409 ) );
		}
		$base  = sanitize_user( strstr( $email, '@', true ), true );
		$login = '' !== $base ? $base : 'agridoc';
		$i     = 0;
		while ( username_exists( $login ) ) {
			$i++;
			$login = $base . $i;
		}
		$id = wp_insert_user(
			array(
				'user_login'   => $login,
				'user_email'   => $email,
				'user_pass'    => $pass,
				'display_name' => $name,
				'role'         => 'subscriber',
			)
		);
		if ( is_wp_error( $id ) ) {
			return new WP_Error( 'feldbuch_register', 'Das Konto konnte nicht angelegt werden.', array( 'status' => 400 ) );
		}
		wp_set_current_user( $id );
		wp_set_auth_cookie( $id, true );
		return array( 'ok' => true );
	}
}
