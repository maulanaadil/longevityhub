-- Programs started before automatic enrolment join every upcoming sesi komunitas in their period, one per Monday–Sunday hub week.
INSERT INTO "peserta_acara" ("id", "acara_id", "profil_id", "ditugaskan_oleh")
SELECT gen_random_uuid(), pick."acara_id", pick."profil_id", pick."dijadwalkan_oleh"
FROM (
  SELECT DISTINCT ON (pm."profil_id", date_trunc('week', a."mulai" AT TIME ZONE coalesce(h."zona_waktu", 'Asia/Jakarta')))
    a."id" AS "acara_id",
    pm."profil_id",
    pm."dijadwalkan_oleh",
    coalesce(h."zona_waktu", 'Asia/Jakarta') AS "zona_waktu",
    date_trunc('week', a."mulai" AT TIME ZONE coalesce(h."zona_waktu", 'Asia/Jakarta')) AS "minggu"
  FROM "program_member" pm
  JOIN "acara_komunitas" a ON a."hub_id" = pm."hub_id"
  LEFT JOIN "hub_ref" h ON h."hub_id" = pm."hub_id"
  WHERE pm."status" = 'BERJALAN'
    AND pm."dijadwalkan_oleh" IS NOT NULL
    AND a."status" = 'TERJADWAL'
    AND a."mulai" > now()
    AND (a."mulai" AT TIME ZONE coalesce(h."zona_waktu", 'Asia/Jakarta'))::date BETWEEN pm."mulai" AND pm."berakhir"
  ORDER BY pm."profil_id", date_trunc('week', a."mulai" AT TIME ZONE coalesce(h."zona_waktu", 'Asia/Jakarta')), a."mulai"
) pick
WHERE NOT EXISTS (
  SELECT 1
  FROM "peserta_acara" pa
  JOIN "acara_komunitas" b ON b."id" = pa."acara_id"
  WHERE pa."profil_id" = pick."profil_id"
    AND b."status" <> 'DIBATALKAN'
    AND date_trunc('week', b."mulai" AT TIME ZONE pick."zona_waktu") = pick."minggu"
)
ON CONFLICT DO NOTHING;
