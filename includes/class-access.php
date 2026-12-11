<?php
/**
 * Zugang: Die App-Seite ([feldbuch]) ist nur für Angemeldete sichtbar und die Startseite der Angemeldeten.
 * Besucher werden zur Anmeldung geleitet; Benutzer ohne Admin-Rechte kommen nicht ins WP-Backend.
 */
defined( 'ABSPATH' ) || exit;

class Feldbuch_Access {
	public static function init() {
		add_action( 'template_redirect', array( __CLASS__, 'gate' ), 1 );
		add_action( 'admin_init', array( __CLASS__, 'lock_admin' ), 1 );
		add_filter( 'login_redirect', array( __CLASS__, 'login_redirect' ), 10, 3 );
		add_action( 'pre_get_posts', array( __CLASS__, 'hide_from_visitors' ) );
		add_filter( 'wp_sitemaps_posts_query_args', array( __CLASS__, 'sitemap' ) );
		add_filter( 'wp_robots', array( __CLASS__, 'robots' ) );
		add_filter( 'logout_redirect', array( __CLASS__, 'logout_redirect' ), 10, 1 );
	}

	/** IDs der Seiten, die den Shortcode [feldbuch] enthalten. */
	public static function app_page_ids() {
		static $ids = null;
		if ( null === $ids ) {
			global $wpdb;
			$ids = array_map(
				'intval',
				(array) $wpdb->get_col( "SELECT ID FROM {$wpdb->posts} WHERE post_type='page' AND post_status='publish' AND post_content LIKE '%[feldbuch%'" )
			);
		}
		return $ids;
	}

	public static function app_url() {
		$ids = self::app_page_ids();
		return $ids ? get_permalink( $ids[0] ) : '';
	}

	/** true, wenn die aktuelle Anfrage die App-Seite ist – auch vor dem Haupt-Query (z. B. beim Filter show_admin_bar). */
	public static function is_app_request() {
		if ( function_exists( 'is_page' ) && is_page() && in_array( (int) get_queried_object_id(), self::app_page_ids(), true ) ) {
			return true;
		}
		if ( empty( $_SERVER['REQUEST_URI'] ) ) {
			return false;
		}
		$req_path  = wp_parse_url( wp_unslash( $_SERVER['REQUEST_URI'] ), PHP_URL_PATH );
		$req_query = isset( $_SERVER['QUERY_STRING'] ) ? (string) $_SERVER['QUERY_STRING'] : '';
		// App-Seite als statische Startseite: Permalink ist "/", daher über page_on_front prüfen.
		if ( 'page' === get_option( 'show_on_front' ) && in_array( (int) get_option( 'page_on_front' ), self::app_page_ids(), true ) ) {
			$home_path = wp_parse_url( home_url( '/' ), PHP_URL_PATH );
			if ( untrailingslashit( (string) $home_path ) === untrailingslashit( (string) $req_path ) ) {
				return true;
			}
		}
		foreach ( self::app_page_ids() as $id ) {
			$link  = get_permalink( $id );
			$path  = wp_parse_url( $link, PHP_URL_PATH );
			$query = (string) wp_parse_url( $link, PHP_URL_QUERY );
			if ( $path && '/' !== $path && untrailingslashit( $path ) === untrailingslashit( (string) $req_path ) ) {
				return true;
			}
			if ( '' !== $query && $query === $req_query ) {
				return true;
			}
		}
		return false;
	}

	private static function is_admin_user() {
		return current_user_can( 'manage_options' );
	}

	public static function gate() {
		if ( is_user_logged_in() ) {
			// Startseite der Angemeldeten: die App (Administratoren sehen weiter die normale Startseite)
			if ( is_front_page() && ! in_array( (int) get_queried_object_id(), self::app_page_ids(), true ) && ! self::is_admin_user() && apply_filters( 'feldbuch_start_is_app', true ) ) {
				$u = self::app_url();
				if ( $u ) {
					wp_safe_redirect( $u );
					exit;
				}
			}
			return;
		}
		// Beitrittsseite einer Einladung: auch für Besucher sichtbar (Anmeldung bzw. Konto erstellen dort).
		if ( isset( $_GET[ Feldbuch_Invite::PARAM ] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			nocache_headers();
			header( 'Referrer-Policy: no-referrer' );
			return;
		}
		// Installierte App (?source=pwa): nur die leere App-Hülle ohne Daten; die App richtet sich selbst ein bzw. nutzt ihr Zugangs-Token.
		if ( isset( $_GET['source'] ) && 'pwa' === $_GET['source'] ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			nocache_headers();
			return;
		}
		if ( is_page() && in_array( (int) get_queried_object_id(), self::app_page_ids(), true ) && apply_filters( 'feldbuch_login_required', true ) ) {
			wp_safe_redirect( wp_login_url( get_permalink() ) );
			exit;
		}
	}

	/** Benutzer ohne Admin-Rechte brauchen das Backend nicht. */
	public static function lock_admin() {
		if ( self::is_admin_user() || ! is_user_logged_in() || wp_doing_ajax() || wp_doing_cron() || ! apply_filters( 'feldbuch_lock_admin', true ) ) {
			return;
		}
		$u = self::app_url();
		if ( $u ) {
			wp_safe_redirect( $u );
			exit;
		}
	}

	public static function login_redirect( $to, $requested, $user ) {
		if ( ! ( $user instanceof WP_User ) || user_can( $user, 'manage_options' ) ) {
			return $to;
		}
		$u = self::app_url();
		if ( ! $u ) {
			return $to;
		}
		// ausdrücklich gewünschtes Ziel im Frontend (z. B. zurück zur App) beibehalten
		if ( $requested && false === strpos( $requested, 'wp-admin' ) ) {
			return $requested;
		}
		return $u;
	}

	public static function logout_redirect( $to ) {
		return home_url( '/' );
	}

	/** Für Besucher aus Suche, Feeds und Archiven ausblenden. */
	public static function hide_from_visitors( $q ) {
		if ( is_user_logged_in() || is_admin() || ! $q->is_main_query() || ! ( $q->is_search() || $q->is_feed() || $q->is_archive() ) ) {
			return;
		}
		$ids = self::app_page_ids();
		if ( $ids ) {
			$q->set( 'post__not_in', array_merge( (array) $q->get( 'post__not_in' ), $ids ) );
		}
	}

	public static function sitemap( $args ) {
		$ids = self::app_page_ids();
		if ( $ids ) {
			$args['post__not_in'] = array_merge( isset( $args['post__not_in'] ) ? (array) $args['post__not_in'] : array(), $ids );
		}
		return $args;
	}

	public static function robots( $robots ) {
		if ( is_page() && in_array( (int) get_queried_object_id(), self::app_page_ids(), true ) ) {
			$robots['noindex']  = true;
			$robots['nofollow'] = true;
			unset( $robots['follow'], $robots['index'] );
		}
		return $robots;
	}
}
