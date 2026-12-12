<?php
if ( ! defined( 'ABSPATH' ) ) {
        exit;
}

/**
 * Plattform-Schicht für das gehostete Portal.
 * Der Free-Plan gilt pro Betrieb: ein Benutzer und zwei verbundene Geräte.
 * Ohne Portal-Modus bleibt eine selbst gehostete Installation ohne diese Grenzen.
 */
class Feldbuch_Platform {

        const OPTION       = 'feldbuch_portal';
        const PLAN_FREE    = 'free';
        const FREE_USERS   = 1;
        const FREE_CLIENTS = 2;
        const FREE_SEATS   = 3;

        public static function enabled() {
                $on = defined( 'FELDBUCH_PORTAL' ) ? (bool) FELDBUCH_PORTAL : (bool) get_option( self::OPTION, 0 );
                return (bool) apply_filters( 'feldbuch_platform_enabled', $on );
        }

        public static function plan( $farm_id ) {
                return (string) apply_filters( 'feldbuch_platform_plan', self::PLAN_FREE, (int) $farm_id );
        }

        /** 0 bedeutet unbegrenzt. */
        public static function limits( $farm_id ) {
                $limits = array(
                        'max_users'   => self::FREE_USERS,
                        'max_clients' => self::FREE_CLIENTS,
                        'max_seats'   => self::FREE_SEATS,
                );
                if ( ! self::enabled() ) {
                        $limits = array( 'max_users' => 0, 'max_clients' => 0, 'max_seats' => 0 );
                }
                return (array) apply_filters( 'feldbuch_platform_limits', $limits, (int) $farm_id, self::plan( $farm_id ) );
        }

        public static function user_count( $farm_id ) {
                return Feldbuch_DB::member_count( (int) $farm_id );
        }

        public static function client_count( $farm_id ) {
                return Feldbuch_DB::client_count( (int) $farm_id );
        }

        public static function seat_count( $farm_id ) {
                return self::user_count( $farm_id ) + self::client_count( $farm_id );
        }

        public static function can_add_user( $farm_id ) {
                $l = self::limits( $farm_id );
                if ( $l['max_users'] > 0 && self::user_count( $farm_id ) >= $l['max_users'] ) {
                        return false;
                }
                if ( $l['max_seats'] > 0 && self::seat_count( $farm_id ) >= $l['max_seats'] ) {
                        return false;
                }
                return true;
        }

        public static function can_add_client( $farm_id ) {
                $l = self::limits( $farm_id );
                if ( $l['max_clients'] > 0 && self::client_count( $farm_id ) >= $l['max_clients'] ) {
                        return false;
                }
                if ( $l['max_seats'] > 0 && self::seat_count( $farm_id ) >= $l['max_seats'] ) {
                        return false;
                }
                return true;
        }

        public static function user_limit_message( $farm_id ) {
                $l = self::limits( $farm_id );
                if ( $l['max_users'] > 0 ) {
                        return sprintf( 'Der Free-Betrieb umfasst %d Benutzer. Ein weiterer Benutzer ist in dieser Version nicht möglich.', (int) $l['max_users'] );
                }
                return 'Für diesen Betrieb ist kein weiterer Benutzerplatz frei.';
        }

        public static function client_limit_message( $farm_id ) {
                $l = self::limits( $farm_id );
                if ( $l['max_clients'] > 0 ) {
                        return sprintf( 'Der Free-Betrieb umfasst %d verbundene Geräte. Bitte zuerst ein Gerät widerrufen.', (int) $l['max_clients'] );
                }
                return 'Für diesen Betrieb ist kein weiterer Geräteplatz frei.';
        }

        /** Erster Betrieb des Benutzers, bevorzugt als Inhaber. */
        public static function primary_farm( $user_id ) {
                $farms = Feldbuch_DB::farms_of_user( (int) $user_id );
                foreach ( $farms as $farm ) {
                        if ( 'owner' === $farm->role ) {
                                return (int) $farm->id;
                        }
                }
                return $farms ? (int) $farms[0]->id : 0;
        }

        /** Bevorzugten Betrieb nur übernehmen, wenn der Benutzer dort Mitglied ist. */
        public static function farm_for_user( $user_id, $preferred = 0 ) {
                $preferred = (int) $preferred;
                if ( $preferred > 0 && null !== Feldbuch_DB::role( $preferred, (int) $user_id ) ) {
                        return $preferred;
                }
                return self::primary_farm( (int) $user_id );
        }

        /** Mitglied nur mit freiem Benutzerplatz eintragen. */
        public static function add_member( $farm_id, $user_id, $role = 'worker' ) {
                if ( null !== Feldbuch_DB::role( (int) $farm_id, (int) $user_id ) ) {
                        return true;
                }
                return self::with_lock(
                        (int) $farm_id,
                        function () use ( $farm_id, $user_id, $role ) {
                                if ( ! self::can_add_user( (int) $farm_id ) ) {
                                        return new WP_Error( 'feldbuch_limit_user', self::user_limit_message( (int) $farm_id ), array( 'status' => 409 ) );
                                }
                                Feldbuch_DB::add_member( (int) $farm_id, (int) $user_id, $role );
                                return true;
                        }
                );
        }

        /**
         * Serialisiert Zählung und Eintrag je Betrieb. GET_LOCK ist auf MySQL/MariaDB verfügbar;
         * ohne Lock läuft der Aufruf weiter, damit ältere Umgebungen nicht blockieren.
         */
        public static function with_lock( $farm_id, $callback ) {
                if ( ! self::enabled() || (int) $farm_id <= 0 ) {
                        return $callback();
                }
                $name = self::lock_name( $farm_id );
                $got  = self::acquire( $name );
                try {
                        return $callback();
                } finally {
                        if ( $got ) {
                                self::release( $name );
                        }
                }
        }

        private static function lock_name( $farm_id ) {
                return 'fb_farm_' . (int) $farm_id;
        }

        private static function acquire( $name ) {
                global $wpdb;
                $got = $wpdb->get_var( $wpdb->prepare( 'SELECT GET_LOCK(%s, 5)', $name ) );
                return 1 === (int) $got;
        }

        private static function release( $name ) {
                global $wpdb;
                $wpdb->query( $wpdb->prepare( 'SELECT RELEASE_LOCK(%s)', $name ) );
        }
}
