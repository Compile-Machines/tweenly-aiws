# Tweenly: open-source engine, bayad na cloud, at API para sa developers

**Ideya:** isang engine, tatlong paraan ng paggamit. Libre kapag sariling computer nila, may bayad kapag server mo.

## 1. Paano ito gagamitin
- **Website (cloud mo):** ang UI ngayon, may Guest, Free at Pro pa rin.
- **Cloud API (server mo, may bayad):** gagawa ang developer ng API key sa Settings at tatawag mula sa sarili nilang backend.
- **Local engine (libre):** patatakbuhin nila sa sarili nilang computer. Walang account, key o limit.

## 2. Architecture: 5 microservices
```
browser ───→ ui ───────→ bff ─┬→ job-service ──HTTP──→ engine
developer ──/v1 + key──→ bff  └→ media-service

local:  sariling app ng developer ──/v1──→ engine
```
- **ui** (dating `frontend`): website, admin, at developer page.
- **bff** (dating `backend`): API ng browser, at `/v1` para sa developers.
- **job-service:** accounts, API keys, limits, bayad at jobs. Sariling database.
- **media-service:** video files at FFmpeg. Sariling database.
- **engine (bagong hiwalay):** optical flow. Ngayon, nasa loob pa ito ng job-service. Walang public port sa server mo.

## 3. Ang API, pareho sa cloud at local
```
POST   /v1/videos               i-upload ang video, factor at mode → id
GET    /v1/videos/{id}          status at progress
GET    /v1/videos/{id}/content  i-download ang result
DELETE /v1/videos/{id}          burahin
```
Address at key lang ang papalitan ng developer para lumipat mula local papuntang cloud.

## 4. Mga repo: ang ginawa mo na sa `tweenly-aiws`
Isang main repo at 5 submodules, lahat nasa `Compile-Machines`. README pa lang ang laman nila ngayon.
```
tweenly-aiws/            main repo: Docker Compose, Caddy, deploy script, docs
├── ui/                  tweenly-ui             ← frontend/
├── bff/                 tweenly-bff            ← backend/
├── engine/              tweenly-engine         ← services/interpolation-engine/
└── services/
    ├── job-service/     tweenly-job-service    ← services/job-service/
    └── media-service/   tweenly-media-service  ← services/media-service/
```
- **Dala ng bawat isa ang Git history ng lumang folder nito.** Idudugtong ito sa README commit mo, kaya walang force push.
- Hindi gagalawin ang lumang repo na `InfiniteFlow_AI-1`. Doon pa rin tumatakbo ang live site hanggang Phase D.
- **Mukhang private ang `tweenly-media-service` at `tweenly-aiws`:** hindi sila nakikita ng publiko sa GitHub. Kailangan silang maging public kung open source ang lahat.

## 5. Mga hakbang
**Phase 0: ilipat ang code**

0. Ilipat ang bawat folder at history sa bagong repo nito, ayusin ang mga path, at patakbuhin ang lahat ng tests. Walang babaguhing logic.

**Phase A: engine**

1. Gawing HTTP service ang engine, at ito na ang tatawagin ng job-service.
2. Idagdag ang local API, at isama ang audio na nawawala ngayon sa command line.
3. Ihambing sa luma: pareho dapat ang output, cancel, retry at timeout.

**Phase B: cloud API**

4. API keys sa Settings: gumawa, pangalanan at burahin. Isang beses lang ipapakita ang key, at hash lang ang nasa database.
5. `/v1` sa backend, gamit ang limits, ban at jobs na mayroon na. May limit din sa requests bawat minuto.
6. Kusang burahin ang videos mula sa API pagkalipas ng 24 oras, para hindi mapuno ang disk.
7. Admin: on/off ng API, API limit, at makikita kung galing sa website o API ang video.

**Phase C: para sa developers**

8. Developer page at docs, na may halimbawa sa curl, JavaScript at Python.
9. License at README ng bawat repo.

**Phase D: ilabas**

10. Isang deploy bawat repo: commit sa `main` ng `tweenly-ui`, halimbawa → tests → **ui lang** ang ide-deploy, may rollback.
11. Lumipat sa parehong EC2, Neon at domain. Pananatilihin ang mga video at database.
12. Subukan sa live: isang video sa website, isa sa API, at isa sa local.

Phases 0 hanggang C muna ang gagawin ko. Kailangan ng local commits para mailipat ang history, pero **ikaw ang magpu-push**. Magtatanong ako bago ang Phase D.

## 6. Checks
- Lahat ng tests, at bagong tests para sa keys: mali, binura, naka-ban, lampas sa limit, at video ng ibang user.
- Totoong browser para sa Settings, admin at developer page, pati phone size.
- Pansamantalang database lang, hindi ang live Neon mo.

## 7. Hindi muna kasama
- Webhooks, video mula sa link, at npm o pip package. Magche-check muna ang developer ng status bawat ilang segundo.
- Bayad bawat gamit. Mano-mano pa ang GCash at Maya, kaya kasama muna ang API sa Pro.

## 8. Dapat mong malaman
- **Mabagal pa ang server para sa maraming developers.** Inabot ng 4:16 ang 21 segundong video mo. Sa ganoong bilis, mga 6 na oras ang 30 minutong daily limit ng isang Pro, kaya mga 3 o 4 lang na sagad na Pro users ang kaya bawat araw.
- **Dalawang commit kapag may binago sa submodule:** isa sa repo ng service, at isa sa `tweenly-aiws` para ituro ang bagong version. Hindi hihintayin ng deploy ang pangalawa.
- **Mas maraming trabaho ang 6 repos.** Kapag dalawang service ang binago, unahin ang bff bago ang ui.
- **Puwedeng gamitin ng iba ang engine para makipagkumpitensya.** Ang ibinebenta mo ay ang convenience: walang setup, may UI, at server mo ang gumagana.
- Iisang server ang lahat: kapag down ang EC2, down ang website at API. Tuloy ang mga local.

## 9. Napagpasyahan na
- **Cloud API:** Pro lang. 5 minuto bawat araw sa simula, bawas sa parehong daily limit ng website. Mababago mo ito sa `/admin`.
- **License ng `tweenly-engine`:** Apache-2.0, para malayang magamit ng developers sa sarili nilang system.
- **License ng `tweenly-aiws`, `ui`, `bff`, `job-service` at `media-service`:** AGPL-3.0, para kailangang i-share ng iba ang binago nila kapag ginawa nilang website ang code mo.

## 10. Kailangan mula sa iyo
- **Gawing public ang `tweenly-media-service` at `tweenly-aiws`** sa GitHub bago ang Phase D, para mapatakbo ng iba ang buong app. Hindi nito pinipigilan ang pagsisimula.
