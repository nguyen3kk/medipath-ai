-- ============================================================================
-- MediPath AI — Dữ liệu mẫu giả lập (Synthetic Seed Data cho Demo & Test)
-- ============================================================================

-- 1. Người dùng giả lập
INSERT INTO users (id, full_name, phone, date_of_birth, sex, consent_at)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'Nguyễn Văn An (Demo)', '0900000001', '1998-05-12', 'male', now()),
  ('22222222-2222-2222-2222-222222222222', 'Trần Thị Bình (Demo)', '0900000002', '1994-11-20', 'female', now())
ON CONFLICT (id) DO NOTHING;

-- 2. Hồ sơ sức khỏe nền giả lập (có dị ứng & thai kỳ để test chống chỉ định OTC)
INSERT INTO health_profiles (user_id, chronic_conditions, allergies, current_medications, is_pregnant)
VALUES
  ('11111111-1111-1111-1111-111111111111', '["viem_da_day"]'::jsonb, '["ibuprofen"]'::jsonb, '[]'::jsonb, false),
  ('22222222-2222-2222-2222-222222222222', '[]'::jsonb, '["penicillin"]'::jsonb, '["acid_folic"]'::jsonb, true)
ON CONFLICT (user_id) DO NOTHING;

-- 3. Cơ sở y tế địa phương mẫu
INSERT INTO providers (id, type, name, address, phone, latitude, longitude, has_emergency)
VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'pharmacy', 'Nhà thuốc An Khang (Cơ sở 1)', '12 Nguyễn Huệ, TP. Long Xuyên', '02963800001', 10.386390, 105.435180, false),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'clinic',   'Phòng khám Đa khoa Trạm Y tế Phường', '45 Trần Hưng Đạo, TP. Long Xuyên', '02963800002', 10.382100, 105.438900, false),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'hospital', 'Bệnh viện Đa khoa Trung tâm Địa phương', '60 Ung Văn Khiêm, TP. Long Xuyên', '02963800115', 10.376500, 105.441200, true)
ON CONFLICT (id) DO NOTHING;

-- 4. Bác sĩ mẫu
INSERT INTO doctors (id, provider_id, full_name, specialty, license_no)
VALUES
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'BS. CKI Lê Minh Khoa', 'Nội tổng quát', 'CCHN-AG-00101'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'BS. CKII Phạm Thu Hà', 'Truyền nhiễm & Hô hấp', 'CCHN-AG-00202')
ON CONFLICT (id) DO NOTHING;

-- 5. Protocol phiên bản v1
INSERT INTO protocols (id, code, version, rules, approved_by, approved_at)
VALUES
  (
    'cccccccc-cccc-cccc-cccc-ccccccccccc1',
    'VN_PRIMARY_TRIAGE',
    1,
    '{"max_followup_turns": 5, "red_flag_override": true, "block_nsaid_if_dengue_suspected": true}'::jsonb,
    'Hội đồng cố vấn nội bộ (Demo)',
    now()
  )
ON CONFLICT (code, version) DO NOTHING;
