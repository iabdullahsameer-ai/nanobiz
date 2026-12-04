-- The server key (service_role) is already all-powerful, but it couldn't evaluate the check
-- constraints that call private.* functions (e.g. private.valid_category), so server-side
-- maintenance updates on businesses failed. Give it the same access the API roles have.
grant usage on schema private to service_role;
grant execute on all functions in schema private to service_role;
alter default privileges in schema private grant execute on functions to service_role;
