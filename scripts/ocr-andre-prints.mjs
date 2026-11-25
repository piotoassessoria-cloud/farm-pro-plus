import fs from 'fs'
import path from 'path'
import { createWorker } from 'tesseract.js'

const assets = path.join(
  process.env.USERPROFILE || '',
  '.cursor/projects/c-Users-luis-notas-fiscais/assets',
)
const files = [
  'c__Users_luis__AppData_Roaming_Cursor_User_workspaceStorage_39873a17ce9d3be8a98e3eb64aded514_images_image-56b3d7b4-a331-4f8c-a3a8-e362abbd75eb.png',
  'c__Users_luis__AppData_Roaming_Cursor_User_workspaceStorage_39873a17ce9d3be8a98e3eb64aded514_images_image-9aec1fbf-cb74-4c69-ada7-f0ceee8436fb.png',
  'c__Users_luis__AppData_Roaming_Cursor_User_workspaceStorage_39873a17ce9d3be8a98e3eb64aded514_images_image-9fc21065-8214-4613-a1a9-5f785d2791ea.png',
  'c__Users_luis__AppData_Roaming_Cursor_User_workspaceStorage_39873a17ce9d3be8a98e3eb64aded514_images_image-be6d6701-a597-480e-a698-231322b0d0cb.png',
  'c__Users_luis__AppData_Roaming_Cursor_User_workspaceStorage_39873a17ce9d3be8a98e3eb64aded514_images_image-5eef6eff-4f69-49e6-a34f-89ca538667e1.png',
  'c__Users_luis__AppData_Roaming_Cursor_User_workspaceStorage_39873a17ce9d3be8a98e3eb64aded514_images_image-3fbc2749-0351-4307-88c3-e4c051576fb0.png',
  'c__Users_luis__AppData_Roaming_Cursor_User_workspaceStorage_39873a17ce9d3be8a98e3eb64aded514_images_image-1b1621b1-fcd9-447e-9e4e-3fa96101c433.png',
  'c__Users_luis__AppData_Roaming_Cursor_User_workspaceStorage_39873a17ce9d3be8a98e3eb64aded514_images_image-c15f613a-fbe2-48bc-8bbb-ce324adf1093.png',
  'c__Users_luis__AppData_Roaming_Cursor_User_workspaceStorage_39873a17ce9d3be8a98e3eb64aded514_images_image-06c7dee2-bb17-4159-a8e4-042c4579279d.png',
  'c__Users_luis__AppData_Roaming_Cursor_User_workspaceStorage_39873a17ce9d3be8a98e3eb64aded514_images_image-7792922d-ab19-4097-8761-197ee881be77.png',
]

const outDir = path.join(process.cwd(), '.tmp-pdf-andre', 'prints-ocr')
fs.mkdirSync(outDir, { recursive: true })

const worker = await createWorker('por+eng')
for (let i = 0; i < files.length; i++) {
  const fp = path.join(assets, files[i])
  if (!fs.existsSync(fp)) {
    console.error('MISSING', fp)
    continue
  }
  console.log('OCR', i + 1, '/', files.length)
  const { data } = await worker.recognize(fp)
  const out = path.join(outDir, `print-${String(i + 1).padStart(2, '0')}.txt`)
  fs.writeFileSync(out, data.text, 'utf8')
  console.log('wrote', out, 'chars', data.text.length)
}
await worker.terminate()
console.log('done')
