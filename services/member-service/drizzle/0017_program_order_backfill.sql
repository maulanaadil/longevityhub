-- Members who completed the required agreements before Order program existed get their order now.
-- Version checks stay in the app (agreementsComplete); here the latest decision per required type must be accepted.
INSERT INTO "program_member" ("id", "profil_id", "hub_id", "status", "dipesan_pada")
SELECT gen_random_uuid(), p."id", p."hub_id", 'MENUNGGU_PROGRAM', now()
FROM "profil_member" p
WHERE p."status" = 'TERVERIFIKASI'
  AND NOT EXISTS (SELECT 1 FROM "program_member" pm WHERE pm."profil_id" = p."id")
  AND (
    SELECT count(*) FROM (
      SELECT DISTINCT ON (a."jenis") a."jenis", a."disetujui"
      FROM "persetujuan_member" a
      WHERE a."profil_id" = p."id"
        AND a."jenis" IN ('HAK_KEWAJIBAN', 'PRIVASI_DATA', 'KEIKUTSERTAAN_PROGRAM')
      ORDER BY a."jenis", a."diputuskan_pada" DESC
    ) latest
    WHERE latest."disetujui"
  ) = 3;
