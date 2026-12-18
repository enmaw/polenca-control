do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('checkins', 'checkins_sleep_hours_faixa',
        'sleep_hours is null or sleep_hours between 0 and 24'),
      ('water_logs', 'water_logs_cups_faixa',
        'cups between 0 and 100'),
      ('focus_logs', 'focus_logs_minutes_faixa',
        'minutes between 1 and 10080'),
      ('study_items', 'study_items_planned_minutes_faixa',
        'planned_minutes is null or planned_minutes between 1 and 10080'),
      ('bills', 'bills_installments_faixa',
        'installments_total is null or installments_total between 1 and 600'),
      ('bills', 'bills_start_month_formato',
        'start_month is null or start_month ~ ''^\d{4}-(0[1-9]|1[0-2])$'''),
      ('bill_payments', 'bill_payments_month_formato',
        'month ~ ''^\d{4}-(0[1-9]|1[0-2])$'''),
      ('goals', 'goals_month_formato',
        'month ~ ''^\d{4}-(0[1-9]|1[0-2])$'''),
      ('goals', 'goals_target_faixa',
        'target > 0 and target <= 1000000000000'),
      ('goals', 'goals_current_faixa',
        'current >= 0 and current <= 1000000000000'),
      ('reading', 'reading_total_pages_faixa',
        'total_pages between 0 and 1000000'),
      ('reading', 'reading_current_page_faixa',
        'current_page between 0 and 1000000'),
      ('settings', 'settings_water_goal_faixa',
        'water_goal between 1 and 20'),
      ('settings', 'settings_monthly_budget_faixa',
        'monthly_budget_cents >= 0'),
      ('habits', 'habits_color_formato',
        'color ~ ''^#[0-9a-fA-F]{6}$'''),
      ('projects', 'projects_color_formato',
        'color ~ ''^#[0-9a-fA-F]{6}$'''),
      ('subjects', 'subjects_color_formato',
        'color ~ ''^#[0-9a-fA-F]{6}$'''),
      ('habits', 'habits_icon_formato',
        'icon ~ ''^[a-z0-9_-]{1,40}$'''),
      ('tasks', 'tasks_subtasks_forma',
        'jsonb_typeof(subtasks) = ''array'''),
      ('tasks', 'tasks_tags_forma',
        'jsonb_typeof(tags) = ''array'''),
      ('notes', 'notes_tags_forma',
        'jsonb_typeof(tags) = ''array'''),
      ('weekly_notes', 'weekly_notes_habit_ids_forma',
        'jsonb_typeof(habit_ids) = ''array'''),
      ('settings', 'settings_modules_forma',
        'jsonb_typeof(modules) = ''object'''),
      ('settings', 'settings_widgets_forma',
        'widgets is null or jsonb_typeof(widgets) = ''array''')
    ) as t(tabela, nome, regra)
  loop
    if not exists (select 1 from pg_constraint where conname = r.nome) then
      execute format(
        'alter table public.%I add constraint %I check (%s) not valid',
        r.tabela, r.nome, r.regra
      );
    end if;
  end loop;
end $$;
