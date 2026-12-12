<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** Schlanke Admin-Seite: Betriebe anlegen, Benutzer zuordnen, Community-Anmeldung erlauben. */
class Feldbuch_Admin {

	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
	}

	public static function menu() {
		add_options_page( 'agridoc', 'agridoc', 'manage_options', 'feldbuch', array( __CLASS__, 'page' ) );
	}

	public static function page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		global $wpdb;
		$msg = '';
		if ( isset( $_POST['feldbuch_identity'] ) && check_admin_referer( 'feldbuch_identity' ) ) {
			$act = sanitize_key( wp_unslash( $_POST['feldbuch_identity'] ) );
			if ( 'move' === $act ) {
				Feldbuch_Identity::confirm_move();
				$msg = 'Umzug bestätigt. Die Installations-ID bleibt unverändert.';
			} elseif ( 'new' === $act ) {
				Feldbuch_Identity::new_identity();
				$msg = 'Neue Installations-ID vergeben. Die alte ist als Vorgänger vermerkt.';
			}
		}
		if ( isset( $_POST['feldbuch_farm_action'] ) && check_admin_referer( 'feldbuch_farm' ) ) {
			$fid = (int) ( $_POST['farm_id'] ?? 0 );
			$act = sanitize_key( wp_unslash( $_POST['feldbuch_farm_action'] ) );
			if ( $fid && Feldbuch_DB::get_farm( $fid ) ) {
				if ( 'delete' === $act ) {
					Feldbuch_DB::delete_farm( $fid );
					$msg = 'Betrieb samt Daten gelöscht.';
				} elseif ( 'add' === $act ) {
					$user = get_user_by( 'email', sanitize_email( wp_unslash( $_POST['member_email'] ?? '' ) ) );
					$role = sanitize_key( wp_unslash( $_POST['member_role'] ?? 'worker' ) );
					if ( ! $user ) {
						$msg = 'Benutzer nicht gefunden.';
					} elseif ( null !== Feldbuch_DB::role( $fid, $user->ID ) ) {
						$res = Feldbuch_DB::set_role( $fid, $user->ID, $role );
						$msg = is_wp_error( $res ) ? $res->get_error_message() : 'Rolle geändert.';
					} elseif ( in_array( $role, array( 'owner', 'worker', 'viewer', 'recorder' ), true ) ) {
						$res = Feldbuch_Platform::add_member( $fid, $user->ID, $role );
						$msg = is_wp_error( $res ) ? $res->get_error_message() : 'Mitglied zugeordnet.';
					}
				} elseif ( 'remove' === $act ) {
					$res = Feldbuch_DB::remove_member( $fid, (int) ( $_POST['user_id'] ?? 0 ) );
					$msg = is_wp_error( $res ) ? $res->get_error_message() : 'Mitglied entfernt.';
				}
			}
		}
		if ( isset( $_POST['feldbuch_admin'] ) && check_admin_referer( 'feldbuch_admin' ) ) {
			update_option( 'feldbuch_allow_signup', empty( $_POST['allow_signup'] ) ? 0 : 1 );
			update_option( Feldbuch_Platform::OPTION, empty( $_POST['portal'] ) ? 0 : 1 );
			update_option( 'feldbuch_url_imprint', esc_url_raw( wp_unslash( $_POST['url_imprint'] ?? '' ) ) );
			update_option( 'feldbuch_url_privacy', esc_url_raw( wp_unslash( $_POST['url_privacy'] ?? '' ) ) );
			$help = esc_url_raw( wp_unslash( $_POST['url_help'] ?? '' ) );
			if ( $help && ! preg_match( '#^https?://#i', $help ) ) {
				$help = '';
			}
			update_option( 'feldbuch_url_help', $help );
			$support = trim( (string) wp_unslash( $_POST['url_support'] ?? '' ) );
			if ( '' !== $support ) {
				if ( 0 === stripos( $support, 'mailto:' ) ) {
					$mail    = sanitize_email( substr( $support, 7 ) );
					$support = ( $mail && is_email( $mail ) ) ? 'mailto:' . $mail : '';
				} else {
					$support = esc_url_raw( $support );
					if ( ! preg_match( '#^https?://#i', $support ) ) {
						$support = '';
					}
				}
			}
			update_option( 'feldbuch_url_support', $support );
			$late = isset( $_POST['late_days'] ) && '' !== $_POST['late_days'] ? (int) $_POST['late_days'] : 3;
			update_option( 'feldbuch_late_days', max( 0, min( 365, $late ) ) );
			$name = sanitize_text_field( wp_unslash( $_POST['farm_name'] ?? '' ) );
			if ( '' !== $name ) {
				$email = sanitize_email( wp_unslash( $_POST['owner_email'] ?? '' ) );
				$user  = $email ? get_user_by( 'email', $email ) : wp_get_current_user();
				if ( $user ) {
					if ( Feldbuch_Platform::enabled() && Feldbuch_Platform::primary_farm( $user->ID ) ) {
						$msg = 'Dieser Benutzer hat bereits einen Betrieb. Im Portal gilt ein Betrieb je Benutzer.';
					} else {
						$res = Feldbuch_DB::create_farm( $user->ID, $name, sanitize_text_field( wp_unslash( $_POST['betriebsnummer'] ?? '' ) ) );
						$msg = is_wp_error( $res ) ? $res->get_error_message() : 'Betrieb angelegt.';
					}
				} else {
					$msg = 'Benutzer nicht gefunden.';
				}
			} else {
				$msg = 'Einstellungen gespeichert.';
			}
		}
		$farms = $wpdb->get_results( 'SELECT f.*, (SELECT COUNT(*) FROM ' . Feldbuch_DB::t( 'field' ) . ' x WHERE x.farm_id=f.id) AS fields FROM ' . Feldbuch_DB::t( 'farm' ) . ' f ORDER BY f.name' );
		?>
		<div class="wrap">
			<h1><img src="<?php echo esc_url( FELDBUCH_URL . 'assets/agridoc-icon-256.png' ); ?>" alt="" style="width:36px;height:36px;vertical-align:middle;margin-right:8px">agridoc <small style="font-weight:400;font-size:.6em;color:#646970">Dokumentation leicht gemacht</small></h1>
			<?php echo $msg ? '<div class="notice notice-success"><p>' . esc_html( $msg ) . '</p></div>' : ''; ?>
			<?php if ( Feldbuch_Identity::copy_suspected() ) : ?>
				<div class="notice notice-warning"><p><strong>Diese Installation läuft unter einer anderen Adresse als bei der Einrichtung.</strong>
				Ist das ein Umzug, bestätige ihn. Wurde die Datenbank kopiert (z. B. Testsystem), vergib eine neue ID, damit zwei Installationen nicht dieselbe Kennung führen.</p>
				<form method="post"><?php wp_nonce_field( 'feldbuch_identity' ); ?>
					<button class="button" name="feldbuch_identity" value="move">Umzug bestätigen</button>
					<button class="button" name="feldbuch_identity" value="new" onclick="return confirm('Neue Installations-ID vergeben?');">Als neue Installation führen</button>
				</form></div>
			<?php endif; ?>
			<p>Installations-ID: <code><?php echo esc_html( Feldbuch_Identity::install_id() ); ?></code></p>
			<?php $us = get_option( 'feldbuch_update_status' ); ?>
			<p>Version <code><?php echo esc_html( FELDBUCH_VERSION ); ?></code> · Update-Prüfung: <?php echo is_array( $us ) ? esc_html( date_i18n( 'd.m.Y H:i', (int) $us['time'] ) . ' – ' . ( $us['ok'] ? 'neueste Version ' . $us['version'] : 'fehlgeschlagen (' . trim( (string) $us['note'], ' |' ) . ')' ) ) : 'noch nicht erfolgt'; ?></p>
			<?php $mrep = Feldbuch_Entry_Time::migration_report(); ?>
			<?php if ( $mrep ) : ?><p><small><?php echo esc_html( $mrep ); ?></small></p><?php endif; ?>
			<p>Füge <code>[feldbuch]</code> auf einer Seite ein. Die Seite ist nur für angemeldete Benutzer nutzbar.</p>
			<form method="post">
				<?php wp_nonce_field( 'feldbuch_admin' ); ?>
				<input type="hidden" name="feldbuch_admin" value="1">
				<h2>Betrieb anlegen</h2>
				<table class="form-table">
					<tr><th>Betriebsname</th><td><input name="farm_name" class="regular-text"></td></tr>
					<tr><th>Betriebsnummer</th><td><input name="betriebsnummer" class="regular-text"></td></tr>
					<tr><th>Inhaber (E-Mail)</th><td><input name="owner_email" type="email" class="regular-text" placeholder="leer = ich selbst"></td></tr>
				</table>
				<h2>Community-Betrieb</h2>
				<label><input type="checkbox" name="allow_signup" value="1" <?php checked( get_option( 'feldbuch_allow_signup', 0 ) ); ?>>
					Angemeldete Benutzer dürfen selbst einen Betrieb anlegen (zentrale Installation für viele kleine Betriebe)</label>
				<p><label><input type="checkbox" name="portal" value="1" <?php checked( get_option( Feldbuch_Platform::OPTION, 0 ) ); ?>>
					Portal-Modus: Free-Grenzen pro Betrieb (1 Benutzer, 2 verbundene Geräte, 3 Plätze)</label></p>
				<h2>Zeitangaben</h2>
				<table class="form-table">
					<tr><th>Hinweis nach … Tagen</th><td><input name="late_days" type="number" min="0" max="365" step="1" class="small-text" value="<?php echo esc_attr( Feldbuch_Entry_Time::late_days() ); ?>">
						<p class="description">Einträge, die mehr als so viele Kalendertage nach der Durchführung erfasst werden, werden als „nachträglich erfasst“ gekennzeichnet. 0 = schon ab dem nächsten Tag. Gilt für App, PDF und Export.</p></td></tr>
				</table>
				<h2>Hilfe und Support</h2>
				<p>Die lokale Kurzhilfe ist immer in der App verfügbar und funktioniert nach der Installation auch offline. Zusätzliche Adressen sind freiwillig; leere Felder blenden den jeweiligen Knopf aus.</p>
				<table class="form-table">
					<tr><th>Ausführliche Hilfe (URL)</th><td><input name="url_help" type="url" class="regular-text" placeholder="https://…" value="<?php echo esc_attr( get_option( 'feldbuch_url_help', '' ) ); ?>"><p class="description">Nur http/https. Leer = nur lokale Kurzhilfe.</p></td></tr>
					<tr><th>Support (URL oder mailto:)</th><td><input name="url_support" type="text" class="regular-text" placeholder="mailto:hilfe@example.at oder https://…" value="<?php echo esc_attr( get_option( 'feldbuch_url_support', '' ) ); ?>"><p class="description">Nur http/https oder eine geprüfte mailto-Adresse. Leer = kein Support-Knopf.</p></td></tr>
				</table>
				<h2>Impressum und Datenschutz</h2>
				<p>Die Links erscheinen unten in der App. Wer die Anwendung für andere Betriebe anbietet (Community), braucht ein Impressum und eine Datenschutzerklärung. Die App überträgt die IP-Adresse der Nutzer an Kartenanbieter (Esri, basemap.at, OpenStreetMap) und bei der Ortssuche den Suchtext an Nominatim. Das gehört in die Datenschutzerklärung. Kein Rechtstext, bitte im Zweifel rechtlich prüfen lassen.</p>
				<table class="form-table">
					<tr><th>Impressum (URL)</th><td><input name="url_imprint" type="url" class="regular-text" value="<?php echo esc_attr( get_option( 'feldbuch_url_imprint', '' ) ); ?>"></td></tr>
					<tr><th>Datenschutzerklärung (URL)</th><td><input name="url_privacy" type="url" class="regular-text" value="<?php echo esc_attr( get_option( 'feldbuch_url_privacy', '' ) ); ?>"></td></tr>
				</table>
				<?php if ( get_option( 'feldbuch_allow_signup', 0 ) && ( ! get_option( 'feldbuch_url_imprint', '' ) || ! get_option( 'feldbuch_url_privacy', '' ) ) ) : ?>
					<div class="notice notice-warning inline"><p><strong>Community-Betrieb ist aktiv, aber Impressum oder Datenschutzerklärung fehlt.</strong></p></div>
				<?php endif; ?>
				<?php submit_button(); ?>
			</form>
			<h2>Betriebe</h2>
			<table class="widefat striped"><thead><tr><th>Name</th><th>Betriebsnr.</th><th>Flächen</th><th>Benutzer / Geräte</th><th></th></tr></thead><tbody>
			<?php
			foreach ( $farms as $f ) :
				$cnt = Feldbuch_DB::farm_counts( (int) $f->id );
				$msg_del = sprintf( 'Betrieb "%s" mit %d Flächen, %d Einträgen, %d Geräten und %d Plänen endgültig löschen? Das kann nicht rückgängig gemacht werden.', $f->name, $cnt['field'], $cnt['entry'], $cnt['device'], $cnt['plan'] );
				?>
				<tr><td><?php echo esc_html( $f->name ); ?></td><td><?php echo esc_html( $f->betriebsnummer ); ?></td><td><?php echo (int) $f->fields; ?></td>
							<td><?php
							$lim = Feldbuch_Platform::limits( (int) $f->id );
							echo esc_html( Feldbuch_Platform::user_count( (int) $f->id ) . ' / ' . ( $lim['max_users'] ? (int) $lim['max_users'] : '∞' ) . ' · ' . Feldbuch_Platform::client_count( (int) $f->id ) . ' / ' . ( $lim['max_clients'] ? (int) $lim['max_clients'] : '∞' ) );
							?></td>
				<td>
					<?php foreach ( Feldbuch_DB::members( (int) $f->id ) as $m ) : ?>
						<form method="post" style="margin:0 0 4px"><?php wp_nonce_field( 'feldbuch_farm' ); ?>
							<input type="hidden" name="farm_id" value="<?php echo (int) $f->id; ?>"><input type="hidden" name="user_id" value="<?php echo (int) $m['user_id']; ?>">
							<?php echo esc_html( $m['name'] . ' (' . $m['email'] . ') – ' . $m['role'] ); ?>
							<button class="button-link-delete" name="feldbuch_farm_action" value="remove" onclick="return confirm('Mitglied entfernen?');">entfernen</button>
						</form>
					<?php endforeach; ?>
					<form method="post" style="margin-top:6px"><?php wp_nonce_field( 'feldbuch_farm' ); ?>
						<input type="hidden" name="farm_id" value="<?php echo (int) $f->id; ?>">
						<input type="email" name="member_email" placeholder="E-Mail des Benutzers">
						<select name="member_role"><option value="recorder">Erfasser</option><option value="worker">Mitarbeiter</option><option value="viewer">Nur lesen</option><option value="owner">Inhaber</option></select>
						<button class="button" name="feldbuch_farm_action" value="add">zuordnen</button>
					</form>
				</td>
				<td>
					<form method="post"><?php wp_nonce_field( 'feldbuch_farm' ); ?>
						<input type="hidden" name="farm_id" value="<?php echo (int) $f->id; ?>">
						<button class="button button-link-delete" name="feldbuch_farm_action" value="delete" onclick="return confirm(<?php echo esc_attr( wp_json_encode( $msg_del ) ); ?>);">Betrieb löschen</button>
					</form>
				</td></tr>
			<?php endforeach; ?>
			</tbody></table>
		</div>
		<?php
	}
}
