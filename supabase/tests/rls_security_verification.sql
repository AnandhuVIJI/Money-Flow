-- MoneyFlow Multi-User RLS & Ownership Security Verification Script (Tests 1–10)
-- Run in Supabase SQL Editor or psql against a migrated database.
-- Wrapped in BEGIN ... ROLLBACK so test users and data are never persisted.

begin;

do $$
declare
  v_user_a uuid := gen_random_uuid();
  v_user_b uuid := gen_random_uuid();
  v_acc_a uuid;
  v_acc_b uuid;
  v_tx_a uuid;
  v_tx_b uuid;
  v_goal_b uuid;
  v_count integer;
  v_err_caught boolean;
begin
  -- Provision two separate auth users (triggers handle_new_user seeding)
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values
    (v_user_a, 'security-user-a@example.test', '{"full_name":"User A"}'::jsonb, 'authenticated', 'authenticated'),
    (v_user_b, 'security-user-b@example.test', '{"full_name":"User B"}'::jsonb, 'authenticated', 'authenticated');

  select id into v_acc_a from public.accounts where user_id = v_user_a and account_type = 'bank' limit 1;
  select id into v_acc_b from public.accounts where user_id = v_user_b and account_type = 'bank' limit 1;

  -- Seed User A expense as User A
  perform set_config('request.jwt.claim.sub', v_user_a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;

  insert into public.transactions (user_id, type, amount, title, category_name, tx_date, account_id, receipt_path)
  values (v_user_a, 'expense', 500, 'User A Coffee', 'Food & Dining', current_date, v_acc_a, v_user_a::text || '/a-receipt.png')
  returning id into v_tx_a;

  -- Test 1: User A can access their own expenses
  select count(*) into v_count from public.transactions where id = v_tx_a;
  if v_count <> 1 then raise exception 'Test 1 failed: User A cannot read own expense'; end if;

  -- Switch session to User B
  perform set_config('request.jwt.claim.sub', v_user_b::text, true);

  insert into public.transactions (user_id, type, amount, title, category_name, tx_date, account_id, receipt_path)
  values (v_user_b, 'expense', 1200, 'User B Dinner', 'Food & Dining', current_date, v_acc_b, v_user_b::text || '/b-receipt.png')
  returning id into v_tx_b;

  insert into public.savings_goals (user_id, name, category, target_amount)
  values (v_user_b, 'User B Secret Goal', 'Emergency Fund', 50000)
  returning id into v_goal_b;

  -- Test 2: User B can access their own expenses
  select count(*) into v_count from public.transactions where id = v_tx_b;
  if v_count <> 1 then raise exception 'Test 2 failed: User B cannot read own expense'; end if;

  -- Switch session back to User A
  perform set_config('request.jwt.claim.sub', v_user_a::text, true);

  -- Test 3: User A cannot read User B's expenses
  select count(*) into v_count from public.transactions where id = v_tx_b or user_id = v_user_b;
  if v_count <> 0 then raise exception 'Test 3 failed: User A read User B expenses'; end if;

  -- Test 4: User A cannot edit User B's transactions
  update public.transactions set title = 'Hacked by A' where id = v_tx_b;
  get diagnostics v_count = row_count;
  if v_count <> 0 then raise exception 'Test 4 failed: User A updated User B transaction'; end if;

  -- Test 5: User A cannot delete User B's accounts
  delete from public.accounts where id = v_acc_b;
  get diagnostics v_count = row_count;
  if v_count <> 0 then raise exception 'Test 5 failed: User A deleted User B account'; end if;

  -- Test 6: User A cannot access User B's savings goals
  select count(*) into v_count from public.savings_goals where id = v_goal_b;
  if v_count <> 0 then raise exception 'Test 6 failed: User A accessed User B savings goal'; end if;

  -- Test 7: User A cannot attach User B's receipt path
  v_err_caught := false;
  begin
    insert into public.transactions (user_id, type, amount, title, category_name, tx_date, account_id, receipt_path)
    values (v_user_a, 'expense', 100, 'Receipt Probe', 'Other Expenses', current_date, v_acc_a, v_user_b::text || '/b-receipt.png');
  exception when insufficient_privilege then
    v_err_caught := true;
  end;
  if not v_err_caught then raise exception 'Test 7 failed: User A referenced User B receipt path'; end if;

  -- Test 8a: User A cannot spoof user_id = User B on insert
  v_err_caught := false;
  begin
    insert into public.transactions (user_id, type, amount, title, category_name, tx_date, account_id)
    values (v_user_b, 'expense', 999, 'Spoofed Tx', 'Other Expenses', current_date, v_acc_a);
  exception when insufficient_privilege then
    v_err_caught := true;
  end;
  if not v_err_caught then raise exception 'Test 8a failed: User A spoofed user_id on insert'; end if;

  -- Test 8b: User A cannot attach own transaction to User B's account
  v_err_caught := false;
  begin
    insert into public.transactions (user_id, type, amount, title, category_name, tx_date, account_id)
    values (v_user_a, 'expense', 999, 'Cross-Account IDOR', 'Other Expenses', current_date, v_acc_b);
  exception when insufficient_privilege then
    v_err_caught := true;
  end;
  if not v_err_caught then raise exception 'Test 8b failed: User A attached transaction to User B account'; end if;

  -- Test 8c: User A cannot transfer ownership of own transaction to User B
  v_err_caught := false;
  begin
    update public.transactions set user_id = v_user_b where id = v_tx_a;
  exception when insufficient_privilege then
    v_err_caught := true;
  end;
  if not v_err_caught then raise exception 'Test 8c failed: User A changed user_id on update'; end if;

  -- Test 9: Unauthenticated anon role cannot access private financial tables
  reset role;
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', 'anon', true);
  set local role anon;

  v_err_caught := false;
  begin
    perform count(*) from public.transactions;
  exception when insufficient_privilege then
    v_err_caught := true;
  end;
  if not v_err_caught then raise exception 'Test 9 failed: anon role could query transactions'; end if;

  reset role;
  raise notice 'ALL 10 MULTI-USER SECURITY TESTS PASSED SUCCESSFULLY.';
end;
$$;

rollback;
