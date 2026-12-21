-- Run manually with psql for the verified existing account, after V23.
-- Provide owner_id and owner_email as psql variables from a trusted private source.
-- There is no application endpoint or default email for claiming ownership.
\set ON_ERROR_STOP on
BEGIN;
LOCK TABLE app_user IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE chosen_owner ON COMMIT DROP AS
 SELECT id FROM app_user
 WHERE id=:'owner_id'::uuid AND email=lower(trim(:'owner_email'))
   AND NOT blocked AND access_role='USER';
DO $$
BEGIN
 IF (SELECT count(*) FROM chosen_owner)<>1 OR EXISTS (SELECT FROM app_user WHERE access_role='OWNER') THEN
   RAISE EXCEPTION 'Cadastro divergente ou proprietário já definido';
 END IF;
END $$;
UPDATE app_user SET access_role='OWNER',credential_version=credential_version+1,
 recovery_until=NULL,recovery_digest=NULL WHERE id IN (SELECT id FROM chosen_owner);
DELETE FROM spring_session WHERE principal_name IN (SELECT id::text FROM chosen_owner);
INSERT INTO admin_event(actor,subject,action,detail)
 SELECT id,id,'BOOTSTRAP','Primeiro proprietário definido' FROM chosen_owner;
COMMIT;
