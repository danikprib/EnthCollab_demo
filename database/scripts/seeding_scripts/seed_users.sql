INSERT INTO "Users" ("Username", "Email", "PasswordHash", "MemberSince", "Bio")
VALUES
    (
        'alice_fw',
        'alice.fw@example.com',
        '$2a$11$svkh424ZaF2LMwmuYSQP8O/6k1C/al.M4W.8Jwjq9pRo4TPP9tVTa',
        NOW(),
        'Embedded firmware engineer'
    ),
    (
        'bob_pcb',
        'bob.pcb@example.com',
        '$2a$11$oc.FLvDRRKej524lgMECz./SGJkCEKAaVDDtKrkLJXUWoS1NNhVkq',
        NOW(),
        'PCB designer'
    ),
    (
        'charlie_web',
        'charlie.web@example.com',
        '$2a$11$1JztYFye9czS3t/shiTLdO459odYJ7M.deN2.2l6xdCZdwzEkEyya',
        NOW(),
        'Web developer'
    ),
    (
        'eve_cv',
        'eve.cv@example.com',
        '$2a$11$IjvHh0ZYkgS423E/DZneU.XkCcl/g094V0vDQNrVUiazDU0S6XZ3u',
        NOW(),
        'AI / Machine learning & computer vision expert'
    ),
    (
        'frank_mech',
        'frank.mech@example.com',
        '$2a$11$P8yjx/XNvJKNZwFZF04H5.R.8ix01PQSAkK3ReZaYraZOxMRpkNg2',
        NOW(),
        'Mechanical engineer and 3d printing guy'
    ),
    (
        'grace_db',
        'grace.db@example.com',
        '$2a$11$w2I6fcpUB3ZWFtp313wx2.hOZhXSyriBelQ/LB57FwJql38OqiriG',
        NOW(),
        'database specialist'
    ),
    (
        'heidi_test',
        'heidi.test@example.com',
        '$2a$11$ujOJa8PexFedogCt52qVk.T64fU5QhgpZj2879eYE621h0tnjso0C',
        NOW(),
        'testing and documentation expert'
    )
ON CONFLICT ("Username") DO NOTHING;

INSERT INTO "Users" ("Username", "Email", "PasswordHash", "MemberSince", "Bio", "Role")
VALUES
    (
        'daniil_admin',
        'daniil.admin@example.com',
        '$2a$11$UpaCII5Fuctf3LRAwiE7WOeqk9xLrOb.0vFl9pGTo4taz8er.YgaG',
        NOW(),
        'admin and PO',
	'Admin'
    )
ON CONFLICT ("Username") DO NOTHING;