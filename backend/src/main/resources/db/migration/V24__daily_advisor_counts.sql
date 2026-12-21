-- Only daily platform totals. No user identifiers, requests, responses or amounts.
CREATE TABLE advisor_day (
 day date PRIMARY KEY,
 responses bigint NOT NULL,
 model_used bigint NOT NULL,
 rag bigint NOT NULL,
 failures bigint NOT NULL,
 CHECK (responses>=0 AND failures>=0 AND model_used BETWEEN 0 AND responses AND rag BETWEEN 0 AND responses)
);
