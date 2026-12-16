================================================================
  DEAR LIFE STUDIO — V7.4 (พากย์หญิง 1 + พากย์ชาย 1 + ดนตรี 1)
================================================================

โครงสร้างคลิป Reels รายวันใน V7.4 (ทุกเช้า 06:00 น.):
- คลิปที่ 1 (สล็อต 7): 🎙️ พากย์เสียงผู้หญิง (Gemini TTS ฟรีด้วยคีย์เดิม • สลับเสียง Sulafat/Vindemiatrix/Achernar/Aoede/Zephyr/Kore ตามอารมณ์หมวด)
- คลิปที่ 2 (สล็อต 8): 🎙️ พากย์เสียงผู้ชาย (Gemini TTS ฟรีด้วยคีย์เดิม • สลับเสียง Charon/Enceladus/Fenrir/Alnilam/Orus/Puck ตามอารมณ์หมวด)
- คลิปที่ 3 (สล็อต 9): ♫ ดนตรีเปียโน/กีตาร์ + เสียงบรรยากาศล้วน (ฝนตก/ทะเล/ไวนิล/ลมป่า/กองไฟ)
* ระบบสำรองอัตโนมัติยังคงแยกหญิง/ชายให้ครบ (ElevenLabs / Edge-TTS Premwadee หญิง & Niwat ชาย)
* ใช้คำลงท้ายและจังหวะการเขียนให้ตรงกับเพศของนักพากย์ (ค่ะ/นะคะ สำหรับคลิปหญิง, ครับ/นะครับ สำหรับคลิปชาย)

ขั้นตอนอัปเดต (1 นาที):
1. แตกไฟล์ ZIP ลาก .github, automation, public และ netlify.toml วางทับในโฟลเดอร์ primevault-v2
2. เปิด Terminal (PowerShell) ใน VS Code แล้วส่งขึ้น GitHub:
   git add -A
   git commit -m "Upgrade to V7.4: 1 Female VO + 1 Male VO + 1 Music daily Reels"
   git pull origin main --no-rebase --no-edit -X ours
   git push origin main
3. ทดสอบรันทันที: GitHub -> Actions -> Dear Life Daily Auto Content Studio -> Run workflow (ติ๊ก force_regenerate)
