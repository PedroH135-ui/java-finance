-- No automatic owner. Bootstrap separately using the verified existing UUID.
ALTER TABLE app_user
 ADD COLUMN access_role varchar(10) NOT NULL DEFAULT 'USER'
   CHECK (access_role IN ('USER','OWNER','ADMIN','SUPPORT')),
 ADD COLUMN blocked boolean NOT NULL DEFAULT false,
 ADD COLUMN last_login_at timestamptz,
 ADD COLUMN recovery_digest varchar(64),
 ADD COLUMN recovery_until timestamptz,
 ADD CONSTRAINT owner_never_blocked CHECK (access_role <> 'OWNER' OR NOT blocked);
CREATE UNIQUE INDEX single_platform_owner ON app_user(access_role) WHERE access_role='OWNER';
CREATE INDEX user_directory ON app_user(lower(display_name), id);

CREATE TABLE admin_policy (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),
 allow_signup boolean NOT NULL DEFAULT true,
 allow_invites boolean NOT NULL DEFAULT false,
 revision bigint NOT NULL DEFAULT 0
);
INSERT INTO admin_policy DEFAULT VALUES;
CREATE TABLE admin_invitation (
 email varchar(254) PRIMARY KEY,
 digest varchar(64) NOT NULL UNIQUE,
 issuer uuid NOT NULL REFERENCES app_user(id),
 expires_at timestamptz NOT NULL
);
CREATE TABLE admin_event (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor uuid NOT NULL REFERENCES app_user(id),
 subject uuid REFERENCES app_user(id),
 action varchar(40) NOT NULL,
 detail varchar(160) NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_subject_history ON admin_event(subject,id DESC);
