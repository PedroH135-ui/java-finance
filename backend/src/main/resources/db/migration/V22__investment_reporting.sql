-- Additive read projections. No edits to movements, manual decisions or balances.
-- The V21 application can continue using its original views during rollout or rollback.
ALTER TABLE bank_financial_nature ADD COLUMN bank_position_id uuid REFERENCES bank_investment(id);
CREATE TABLE financial_position_day (
 owner_id uuid NOT NULL REFERENCES app_user(id), day date NOT NULL,
 accounts numeric(24,2) NOT NULL, invested numeric(24,2) NOT NULL,
 checked_at timestamptz NOT NULL, PRIMARY KEY(owner_id,day)
);

-- A strict whole-description match, not a keyword in a PIX memo, fee, reversal or income.
CREATE VIEW automatic_investment AS
 SELECT b.id entry_id,b.owner_id,k.nature,k.instrument
 FROM bank_entry b
 JOIN financial_knowledge k ON k.active AND k.direction=b.direction
    AND k.id IN ('RDB_APPLICATION','RDB_REDEMPTION','CDB_APPLICATION','CDB_REDEMPTION')
    AND k.match_text = regexp_replace(array_to_string(financial_description_terms(b.description),' '),
        '^(aplicacao|resgate)( automatic[ao])?( em| de)? (rdb|cdb)( caixinha( nubank)?)?$','\1 \4')
 WHERE NOT b.hidden AND b.provider_status='POSTED' AND b.state='REVIEW'
   AND b.transfer_id IS NULL AND b.movement_id IS NULL
   AND NOT b.category_auto_blocked AND coalesce(b.category_source,'') NOT IN ('MANUAL','RULE')
   AND (b.category_id IS NULL OR b.category_source='AUTO')
   AND NOT EXISTS (SELECT 1 FROM bank_financial_nature d WHERE d.entry_id=b.id)
   AND NOT EXISTS (SELECT 1 FROM category_correction c WHERE c.owner_id=b.owner_id
     AND c.direction=b.direction AND c.description_key=lower(regexp_replace(trim(b.description),'[[:space:]]+',' ','g')));

CREATE VIEW effective_financial_nature AS
 SELECT v.entry_id,v.owner_id,v.nature,v.instrument,v.position_id,n.bank_position_id,false automatic
 FROM valid_financial_nature v JOIN bank_financial_nature n ON n.entry_id=v.entry_id AND n.owner_id=v.owner_id
 UNION ALL
 SELECT entry_id,owner_id,nature,instrument,NULL::uuid,NULL::uuid,true FROM automatic_investment;

CREATE VIEW recognized_consumption AS
 SELECT f.* FROM consumption_record f
 WHERE NOT EXISTS (SELECT 1 FROM automatic_investment a
    WHERE a.owner_id=f.owner_id AND a.entry_id=f.bank_entry_id);
