# RADTECH PIXEL — Multiplayer & Ethical Backend Blueprint (`docs/NEXT_MULTIPLAYER.md`)

- **สถานะ:** Draft for Approval
- **วันที่:** 2026-11-27
- **commit อ้างอิง:** `c950c8a` (branch: `plan/mmorpg-next`)

> [!IMPORTANT]
> **GitHub Pages Constraint & PDPA Safety (`src.tech.gh-pages`, `src.reg.pdpa-2562`, `dec.15`):** GitHub Pages โฮสต์ได้เฉพาะ **Static Client (HTML/JS/PNG/JSON)** เท่านั้น ไม่สามารถรัน Authoritative WebSocket Server หรือ PostgreSQL ได้ เกมจึงแยก Client บน GitHub Pages เชื่อมต่อ WebSocket/HTTPS ไปยัง **Singapore Backend (`ap-southeast-1`)** โดยต้องผ่านเกณฑ์ **PDPA พ.ศ. 2562 (ห้ามเก็บ/พิมพ์ PHI คนไข้จริงเด็ดขาด + Minor Age/Parent Gate ม.20)**

## สรุป (Executive Summary)
- วิเคราะห์ **8 Backend Candidates** เชิงวิศวกรรมและงบประมาณจริงในภูมิภาค **Singapore (`ap-southeast-1`)** ที่ระดับโหลด **`50` / `500` / `5,000 CCU`**
- **Selected Architecture (`dec.13`):** **Colyseus TypeScript Authoritative Room Server (Singapore VPS/Colyseus Cloud) + Supabase Auth & PostgreSQL (`ap-southeast-1`)** ผสม Client Static CDN บน **GitHub Pages** — ใช้ Shared TypeScript Types (`src/game/network/contracts.ts`) ร่วมกับ Phaser 3 ทันที, latency ในไทย ~**25–45 ms**, ต้นทุนเริ่ม **`\$15–\$25/ด.`** (`50–250 CCU`)
- แบ่ง Multiplayer Rollout เป็น **Stages A → H**: ตั้งแต่ Ghost/Async Visit บน Frontend → Party Finder & Dungeon 4 คน → Channel-Sharded Hospital Hub (`30–50 คน/ห้อง`) → Authoritative Currency & Drop Ledger
- กำหนด Netcode Parameters ชัดเจน: Simulation Tick `20 Hz` (`50 ms`), Client Interpolation `100 ms`, Reconnect Grace Window `45s`, Rate Limiting ต่อ Socket และ Structured Clinical Quick-Chat เพื่อความปลอดภัยของเยาวชนและนักศึกษา

## สมมติฐาน (Assumptions)
1. ผู้เล่นส่วนใหญ่ (>85%) เชื่อมต่อจากประเทศไทยและเอเชียตะวันออกเฉียงใต้ ส่งผลให้โฮสต์ Region **`sin / sg (ap-southeast-1)`** เป็นเงื่อนไขบังคับสำหรับ Latency ≤ 50 ms
2. เกม **ต้องเล่นโหมด Offline / Solo Clinical Training ได้ 100% บน GitHub Pages** แม้ระบบ Backend จะปิดบำรุงรักษาหรือผู้เล่นไม่ได้ Log-in (เก็บ Progress ใน `localStorage` และ Sync ขึ้น Cloud เฉพาะเมื่อ Sign-in)
3. ไม่มีการเก็บชื่อจริง เลขบัตรประชาชน หรือข้อมูลผู้ป่วยจริง (`Zero Real PHI Rule` — ใช้ Student Display Handle แบบนามแฝงเท่านั้น)

## การตัดสินใจหลักที่เกี่ยวข้อง
อ้างอิง [NEXT_DECISION_LOG.md](file:///c:/Users/phumshop/Desktop/เว้ปอ่านหนังสือ/docs/NEXT_DECISION_LOG.md): `dec.13` (`colyseus_ts_sg_plus_supabase`), `dec.14` (`sharded_hub_channels_plus_instanced_dungeons`), `dec.15` (`quick_chat_emotes_plus_moderated_party_chat`).

---

## 1. GitHub Pages Capabilities vs Dedicated Game Backend

| Requirement for RADTECH MMORPG | GitHub Pages Static Hosting (`src.tech.gh-pages`) | Dedicated Backend (`Colyseus + Supabase SG`) |
|---|---|---|
| Distribute Phaser 3 JS/CSS/Assets globally | ✅ Free, CDN HTTPS (`phumshoprt.github.io/RTPIXEL_GAME/`) | Optional or Proxy Assets |
| WebSocket Real-time Position Sync (20 Hz) | ❌ Unsupported (Static files only) | ✅ Persistent Room State + Binary Schema Delta |
| Prevent `localStorage` Coin / Item Tampering | ❌ Client-side storage editable via DevTools | ✅ Server-Authoritative Drop & Wallet Ledger |
| Cross-Device Login & Cohort Leaderboards | ❌ Browser-local only | ✅ Supabase Auth + Row-Level Security Postgres |
| Party Matchmaking & 4P Boss Phase Lock | ❌ Impossible | ✅ Room Reservations & Deterministic Boss Timer |

---

## 2. Backend Comparison Matrix (8 Options · SG Latency & Cost at 50 / 500 / 5,000 CCU)

อ้างอิงราคาสาธารณะ ณ `2026-11` (`src.tech.backends`): *(หมายเหตุ: ตัวเลข >500 CCU เป็นการประมาณการ Bandwidth & Compute ตาม Public Rate Card ที่ควร Stress-Test ก่อน Production)*

| Stack Option | TypeScript / Phaser Fit | Expected SG → BKK RTT | Est. Cost @ **50 CCU** | Est. Cost @ **500 CCU** | Est. Cost @ **5,000 CCU** | Verdict |
|---|---|---:|---:|---:|---:|---|
| **1. Colyseus + Supabase SG [SELECTED]** | Native TS + `@colyseus/sdk` + Schema Delta | **~28–45 ms** | **\$15–\$25 / mo** *(Colyseus Starter \$15 + Supabase Free)* | **\$70–\$110 / mo** *(2–3x App Nodes + Supabase Pro \$25)* | **\$450–\$750 / mo** *(Cluster Redis + Scaled DB)* | ✅ Best Dev Velocity + Authoritative + Phased Cost |
| **2. Self-Hosted Colyseus/uWS on SG VPS (`DO/Vultr`) + Postgres** | Native TS | **~25–42 ms** | **\$10–\$12 / mo** *(2 GB VPS)* | **\$24–\$48 / mo** *(4–8 GB VPS + Managed PG)* | **\$220–\$450 / mo** *(Load Balancer + 4+ Nodes)* | Strong Cost-Optimized Alternative if Ops skill available |
| **3. Cloudflare Workers + Durable Objects (`DO`) + Supabase** | WebSocket TS (Manual Binary/JSON State; DO hibernates) | **~20–40 ms** (BKK/SIN edge) | **\$5–\$10 / mo** *(Workers \$5 + Zero Egress)* | **\$30–\$65 / mo** *(WS message + DO GB-s)* | **\$280–\$550 / mo** *(High DO req count @ 20Hz)* | Good Serverless alternative; more boilerplate than Colyseus |
| **4. Heroic Labs Nakama (Self-Host SG VPS)** | REST/WebSocket Go/TS runtime (`Apache 2.0`) | **~30–48 ms** | **\$20 / mo** *(4 GB VPS + Postgres)* | **\$60 / mo** | **\$350+ / mo** *(Managed Heroic Cloud **\$600+/mo**)* | Feature-rich social/clan, heavier runtime footprint |
| **5. Supabase Realtime Broadcast + Postgres Only** | JS SDK; Good Chat/Presence, Weak Tick Loop | **~30–50 ms** | **\$0–\$25 / mo** | **\$25–\$95 / mo** *(Message quota overages)* | ❌ Weak for authoritative 20Hz combat | Use Supabase for Auth/DB only — not real-time combat loop |
| **6. Firebase (`Spark / Blaze` RTDB + Firestore)** | No Authoritative Node Loop (Rules only) | **~35–60 ms** | **\$0–\$20 / mo** | **\$80–\$220 / mo** *(Write op billing explosion @ 20Hz)* | ❌ Prohibitive write cost & Client cheat risk | Reject for action dungeon tick |
| **7. Microsoft PlayFab** | Account/Catalog SaaS (`\$99/mo Standard`); Needs custom MPS | **~35–60 ms** | **\$0 Dev** (<100k limit) | **\$99+ / mo** + Custom Server VM | **\$400+ / mo** | Overkill SaaS lock-in for Thai educational indie |
| **8. SpacetimeDB** | Rust/C# Server Module (`Free / \$25 Pro`) | Variable edge | **\$0–\$25 / mo** | **\$25–\$100 / mo** | Unproven w/ Phaser TS schema | Team must learn Rust/C# module workflow |

---

## 3. Selected System Architecture & Phased Rollout (`Phase A → H`)

```mermaid
flowchart LR
    C["Browser Client (GitHub Pages)\nPhaser 3.90 + Shared Contracts"] <-->|"WSS 20Hz Delta (Colyseus SDK)"| COL["Colyseus Room Server (SG)\nHubChannelRoom · DungeonRoom · PartyMatchmaker"]
    C <-->|"HTTPS JWT Auth & Static Read"| SUP["Supabase Cloud (ap-southeast-1)\nAuth · PostgreSQL Ledger · RLS"]
    COL <-->|"Service Role Transaction Writes"| SUP
    COL <-->|"Pub/Sub Channel Discovery"| RED["Redis Presence Adapter (Scale Phase 5+)"]
```

### Progressive Rollout Stages (`A` through `H`)
| Stage | Feature Unlocked | Dependencies | Fallback when Offline |
|---|---|---|---|
| **A** | **Async Ghost / Shadow Technologist Showcase** | Static JSON / Optional Supabase read | Reads local built-in Mentor Ghosts |
| **B** | **Account Sign-In + Cloud Save Sync (`v7→v8`)** | Supabase Auth (Email/Google/Anonymous Link) | Auto-plays cleanly via `localStorage` |
| **C** | **Sharded Hospital Hub Presence (`30–50p/channel`)** | `HospitalChannelRoom` (Pos/Anim/Cosmetic/Emotes) | Single-player Plaza (seamless toggle) |
| **D** | **Party Board & 4P Instanced Dungeon Matchmaking** | `MatchmakerQueue` + `DungeonInstanceRoom` | Solo + 1–3 AI Clinical Fellows (`dec.11`) |
| **E** | **Authoritative Boss Burst & Physics Verification** | Server timer + `ExposureModel` shared pure TS validation | Client deterministic offline mode |
| **F** | **Server-Authoritative Coins, Duty Tokens & Pity Loot** | Signed Postgres Transactions (Zero client write!) | Local-only sandbox profile (no leaderboard) |
| **G** | **Cohort / Classroom Mode & Seasonal Event Leaderboards** | Supabase Views + Course Lobby Codes | Personal best records |
| **H** | **Observability, Anti-Cheat Telemetry & Auto-Scale Redis** | Prometheus/Grafana + Colyseus presence adapter | Single-node safe mode |

---

## 4. Netcode Specification, Interpolation, Recovery & Security

1. **Tick, Interpolation & Reconciliation (`20 Hz`):**
   - Server Room ticks at **`20 Hz` (`50 ms`)**; Client renders at `60 fps` using **`100 ms` entity interpolation buffer** (`lerp(prevSnap, currSnap)` + rounded pixel draw `Math.round(x)` เพื่อไม่ให้ Sprite ชิบิสั่น sub-pixel!).
   - Local player uses **Immediate Responsive Input + Light Reconciliation** (Server checks max speed limit + collision map bounds; warp correction only if error `> 32 px`).
2. **Packet Budget Per Client (`Channel 50 Players`):**
   - Only broadcast peers within **Interest Radius (`480×320` world px ≈ viewport + buffer)**; delta-compressed `{ id, qx, qy, dir, state, equipHash }` ≈ `18 bytes/peer/active-tick` (`< 8 KB/s` down per client!).
3. **Disconnect & Reconnect Flow:**
   - เมื่อหลุดการเชื่อมต่อใน `DungeonInstanceRoom`: Server ถือ Slot ไว้ **`45 วินาที`** และให้ AI Fellow ชั่วคราวคุมตัวละครหลบอัตโนมัติ (ไม่ให้ทีมแพ้เพราะเน็ตสะดุด) — ผู้เล่นเข้าใหม่แล้ว Resume State เดิมได้ทันทีด้วย Reconnection Token.
4. **Anti-Tamper & Rate Limiting:**
   - **Coins / XP / Loot Drops:** คำนวณและบันทึกเฉพาะฝั่ง Server หลังตรวจผล Clinical/Dungeon Action (`ExposureModel` รันซ้ำบน Node.js ได้เลยเพราะเป็น Pure TypeScript!)
   - **WebSocket Rate Limit:** Input `≤ 25 msg/s`, Skill Cast ตรวจ Server Cooldown + Global Cooldown `400 ms`, Emote `≤ 1/2s`, Chat `≤ 1/1.5s`.

---

## 5. Thai PDPA (`พ.ศ. 2562`) & Classroom Student Safety (`dec.15`)

- **Strict Anonymous Clinical Content (`ม.26`):** ห้ามระบบ Prompt/Input ใด ๆ รับชื่อคนไข้จริง หรือภาพเอกซเรย์จริงจากภายนอก — ใช้เฉพาะ Asset จำลอง (`HN-SIM-XXXX`) ใน repo เท่านั้น
- **Minor Protection (`ม.20`):** หน้าสร้างบัญชีออนไลน์ตรวจสอบช่วงอายุ:
  - `< 10 ปี`: ต้องมีอีเมล/รหัสยืนยันผู้ปกครอง หรือจำกัดสิทธิ์ให้เล่นแบบ **Offline + Preset Emote Only** (ไม่เปิด Party Text Chat)
  - `10–20 ปี`: แสดง **PDPA Short Thai Notice**, บังคับ Safe Quick-Chat default (สามารถเปิด Party Chat แบบ Filtered ได้เมื่อผู้ปกครอง/สถาบันอนุญาต)
- **Structured Communication Safety:**
  - **Public Hub Zones (`plaza`, `lobby`, `garden`):** อนุญาตเฉพาะ **Clinical Quick-Chat Presets (`16` ประโยค เช่น `"พร้อมตรวจเคส!"`, `"เช็ก Marker R/L ด้วยนะ"`, `"มาลงดันเจี้ยน Scatter กัน"`) + Pixel Emotes** → ตัดปัญหาสแปม, การบูลลี่ และข้อความไม่พึงประสงค์ในห้องสาธารณะได้ **100%**
  - **Party Instance (`4` คน) / Guild:** เปิด Typed Chat พร้อม **Server Profanity/PHI Keyword Masking (เช่น เลขบัตร 13 หลัก/คำหยาบ)** + ปุ่ม **1-Click Mute / Block / Report Log** เสมอ
