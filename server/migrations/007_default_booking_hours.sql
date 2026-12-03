-- Apply the new default business hours to branches that still use the
-- previous system default, while preserving branch-specific owner settings.
UPDATE branches
   SET opening_hours = jsonb_build_object(
     'mon', jsonb_build_object('open', '06:00', 'close', '21:30', 'closed', false),
     'tue', jsonb_build_object('open', '06:00', 'close', '21:30', 'closed', false),
     'wed', jsonb_build_object('open', '06:00', 'close', '21:30', 'closed', false),
     'thu', jsonb_build_object('open', '06:00', 'close', '21:30', 'closed', false),
     'fri', jsonb_build_object('open', '06:00', 'close', '21:30', 'closed', false),
     'sat', jsonb_build_object('open', '06:00', 'close', '21:30', 'closed', false),
     'sun', jsonb_build_object('open', '08:00', 'close', '19:30', 'closed', false),
     'holidayCountry', 'KE'
   )
 WHERE opening_hours IS NULL
    OR opening_hours = jsonb_build_object(
      'mon', jsonb_build_object('open', '08:00', 'close', '20:00', 'closed', false),
      'tue', jsonb_build_object('open', '08:00', 'close', '20:00', 'closed', false),
      'wed', jsonb_build_object('open', '08:00', 'close', '20:00', 'closed', false),
      'thu', jsonb_build_object('open', '08:00', 'close', '20:00', 'closed', false),
      'fri', jsonb_build_object('open', '08:00', 'close', '20:00', 'closed', false),
      'sat', jsonb_build_object('open', '08:00', 'close', '20:00', 'closed', false),
      'sun', jsonb_build_object('open', '08:00', 'close', '20:00', 'closed', false)
    );
