# Manifest: Project Knowledge และ Agent Skills

## สถานะการติดตั้ง

| Skill ID / display name | Source / version | License | Path | Dependencies / platform | Compatible agents / validation | Status |
|---|---|---|---|---|---|---|
| `onakae-api-db-workflow` | สร้างจากหลักฐานใน workspace; ไม่มี release version | ไม่ใช่ external package; project license ยังไม่ยืนยัน | `.agents/skills/onakae-api-db-workflow/SKILL.md` | ไม่มี runtime dependencies; เนื้อหา portable | Agent Skills-compatible agents; frontmatter ตรวจเชิงโครงสร้าง; discovery/invocation ยังไม่ทดสอบ | สร้างแล้ว |
| `onakae-queue-display` | สร้างจากหลักฐานใน workspace; ไม่มี release version | ไม่ใช่ external package; project license ยังไม่ยืนยัน | `.agents/skills/onakae-queue-display/SKILL.md` | ไม่มี runtime dependencies; เนื้อหา portable | Agent Skills-compatible agents; frontmatter ตรวจเชิงโครงสร้าง; discovery/invocation ยังไม่ทดสอบ | สร้างแล้ว |
| `onakae-safe-validation` | สร้างจากหลักฐานใน workspace; ไม่มี release version | ไม่ใช่ external package; project license ยังไม่ยืนยัน | `.agents/skills/onakae-safe-validation/SKILL.md` | ไม่มี runtime dependencies; เนื้อหา portable | Agent Skills-compatible agents; frontmatter ตรวจเชิงโครงสร้าง; discovery/invocation ยังไม่ทดสอบ | สร้างแล้ว |
| External skills | ไม่มี external skill ที่เลือกติดตั้ง | — | — | — | ไม่มีการติดตั้งหรือทดสอบ | ไม่ติดตั้ง |

## External skills ที่ประเมินและไม่ติดตั้ง

| Skill | แหล่งที่ตรวจ | License / Dependencies ที่พบ | เหตุผลที่ไม่ติดตั้ง |
|---|---|---|---|
| Understand-Anything | https://github.com/Egonex-AI/Understand-Anything | MIT; pnpm/TypeScript workspace และ parser dependencies; installer มีการ clone และสร้าง user-level links | งานปัจจุบันไม่จำเป็นต้องติดตั้ง code graph tool; installer กระทบพื้นที่นอก workspace |
| graphify | https://github.com/Graphify-Labs/graphify | Apache-2.0; Python `>=3.11.5,<3.15`, tree-sitter และ dependencies เพิ่มเติม; ต้องมี `uv` สำหรับวิธีติดตั้งที่เอกสารระบุ | Python ผ่านเงื่อนไขแต่ไม่พบ `uv`; dependency set ใหญ่เมื่อเทียบกับงาน |
| qmd-skill | https://github.com/levineam/qmd-skill | ไม่พบ license ใน repository ที่ตรวจ; SKILL ระบุ macOS/Linux และต้องใช้ Bun + `qmd` | ไม่ตรงกับ Windows ที่ตรวจพบและยังขาด provenance/license ที่ยืนยันได้ |
| Ponytail | https://github.com/DietrichGebert/ponytail | MIT; core เป็น prompt แต่มี agent adapters/hooks ซึ่งยังไม่ได้ตรวจครบ | ซ้ำกับแนวทาง engineering ใน prompt แม่แบบ |
| tech-debt-skill | https://github.com/ksimback/tech-debt-skill | ไม่พบ LICENSE file ที่ path ตรวจ; protocol ระบุ Claude Code และใช้ git history | ไม่เป็นกลางข้าม agent และ workspace นี้ไม่มี `.git` |
| napkin | ยังระบุ repository ต้นทางไม่ได้แน่ชัด | License/dependencies ยังไม่ยืนยัน | ไม่ติดตั้ง source ที่ยืนยันไม่ได้ |

## Agent discovery / adapter

Canonical project skills อยู่ที่ `.agents/skills/`. มี workspace-local junctions ไปยัง canonical directory:

- `.github/skills/` สำหรับ Copilot path ใน VS Code
- `.claude/skills/` สำหรับ Claude Code
- Gemini CLI รองรับ `.agents/skills/` โดยตรงตามเอกสารทางการ

Junctions เป็น filesystem links ภายใน workspace เท่านั้น ไม่มีการแก้ global configuration หรือสร้าง background service. ตรวจ `LinkType` เป็น `Junction` และอ่าน `SKILL.md` ผ่านทั้งสองปลายทางได้ แต่ไม่ได้ทดสอบ discovery หรือ invocation ใน Agent จริง. `google.geminicodeassist` ไม่ได้ยืนยันว่าเป็น Gemini CLI harness; `openai.codex-audio` ยังไม่ยืนยันว่าเป็น coding agent.

เอกสาร compatibility ที่ตรวจ:

- VS Code Copilot: https://code.visualstudio.com/docs/agents/reference/agent-skills-reference.md
- Claude Code: https://code.claude.com/docs/en/skills
- Gemini CLI: https://geminicli.com/docs/cli/skills/

## ผลตรวจรับที่ทำจริง

- ตรวจ frontmatter ของ Project Skills ด้วย Python standard library: delimiter, required keys, รูปแบบ name, ความตรงกันระหว่าง name กับ directory, description และ workspace references ผ่าน
- ยังไม่ได้ยืนยันด้วย YAML parser อิสระ เพราะไม่พบ PyYAML/Ruby YAML parser ในเครื่อง และไม่ได้ติดตั้งเครื่องมือเพิ่ม; จึงไม่กล่าวอ้างว่า parser-based YAML validation ผ่าน
- ตรวจ junction type และอ่าน `SKILL.md` ผ่าน `.github/skills/` กับ `.claude/skills/` ได้
- ไม่ได้ทดสอบ skill discovery หรือ invocation ใน Agent จริง; Agent CLI ที่ตรวจไม่พบและ VS Code extension ที่พบไม่ยืนยัน harness ที่มีทักษะใช้งานได้
- ไม่ได้เปิดแอป, เชื่อมต่อฐานข้อมูล, รัน test/build หรือแตะค่า `.env`
