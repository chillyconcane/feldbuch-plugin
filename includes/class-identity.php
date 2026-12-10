<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Eindeutige Kennungen: Installation, Benutzer, Datensätze.
 * Die Installations-ID ist die Grundlage für den späteren Echtheitsnachweis (Stufe 3).
 */
class Feldbuch_Identity {

	public static function uuid() {
		return wp_generate_uuid4();
	}

	/** Kennung dieser Installation. Wird einmal erzeugt und bleibt bei Updates gleich. */
	public static function install_id() {
		$id = get_option( 'feldbuch_install_id' );
		if ( ! $id ) {
			$id = self::uuid();
			update_option( 'feldbuch_install_id', $id, false );
			update_option( 'feldbuch_install_fp', self::fingerprint(), false );
			update_option( 'feldbuch_install_created', gmdate( 'c' ), false );
		}
		return $id;
	}

	/** Kurzer Fingerabdruck der Adresse: erkennt kopierte Installationen (Datenbank-Kopie auf anderer Domain). */
	public static function fingerprint() {
		$host = wp_parse_url( home_url(), PHP_URL_HOST );
		return substr( hash( 'sha256', strtolower( (string) $host ) ), 0, 16 );
	}

	/** true, wenn die Adresse nicht mehr zu der passt, unter der die ID vergeben wurde. */
	public static function copy_suspected() {
		self::install_id();
		return get_option( 'feldbuch_install_fp' ) !== self::fingerprint();
	}

	/** Umzug bestätigen: gleiche ID, neue Adresse. */
	public static function confirm_move() {
		update_option( 'feldbuch_install_fp', self::fingerprint(), false );
	}

	/** Als neue Installation führen: neue ID, alte bleibt als Vorgänger vermerkt. */
	public static function new_identity() {
		$old  = get_option( 'feldbuch_install_id' );
		$hist = (array) get_option( 'feldbuch_install_predecessors', array() );
		if ( $old ) {
			$hist[] = array( 'id' => $old, 'until' => gmdate( 'c' ) );
		}
		update_option( 'feldbuch_install_predecessors', $hist, false );
		delete_option( 'feldbuch_install_id' );
		return self::install_id();
	}

	/** Dauerhafte Benutzerkennung (unabhängig von der WordPress-Nummer). */
	public static function user_uid( $user_id ) {
		$user_id = (int) $user_id;
		if ( ! $user_id ) {
			return '';
		}
		$uid = get_user_meta( $user_id, 'feldbuch_uid', true );
		if ( ! $uid ) {
			$uid = self::uuid();
			update_user_meta( $user_id, 'feldbuch_uid', $uid );
		}
		return $uid;
	}

	public static function user_name( $user_id ) {
		$u = get_userdata( (int) $user_id );
		return $u ? (string) $u->display_name : '';
	}

	/**
	 * Fügt Datensatz-UUID, Ersteller (Kennung + Namensabdruck) hinzu.
	 * Diese Felder werden nie über die Oberfläche geändert.
	 */
	public static function stamp( array $data ) {
		$uid                  = get_current_user_id();
		$data['uuid']         = self::uuid();
		$data['creator_uid']  = self::user_uid( $uid );
		$data['creator_name'] = mb_substr( self::user_name( $uid ), 0, 190 );
		return $data;
	}
}
