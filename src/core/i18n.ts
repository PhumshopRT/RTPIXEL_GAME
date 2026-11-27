/** Bilingual localization tables (Thai default + English) preserving exact reference labels. */
export type Locale = 'th' | 'en';

export const TRANSLATIONS: Record<Locale, Record<string, string>> = {
  th: {
    'app.title': 'RADTECH PIXEL',
    'app.subtitle': 'The X-Ray Chronicles',
    'app.safety_notice': 'SIMULATION ONLY · NOT FOR DIAGNOSIS OR CLINICAL USE',
    'app.rotate_prompt': 'กรุณาหมุนจอเป็นแนวนอนเพื่อเล่นเกม',
    'menu.new_game': 'เริ่มเกมใหม่',
    'menu.confirm_new_game': 'ยืนยันล้างเซฟเดิม · เริ่มใหม่',
    'menu.continue': 'เล่นต่อ',
    'menu.settings': 'ตั้งค่า',
    'hud.student_title': 'Radiography Student',
    'hud.main_mission': 'Main Mission',
    'hud.first_mission_text': 'ไปที่แผนกรังสีวิทยา และรับเคสแรกของคุณ',
    'hud.hospital_map': 'Hospital Map',
    'hud.dock.bag': 'Bag',
    'hud.dock.character': 'Gear',
    'hud.dock.skills': 'Skills',
    'hud.dock.achievement': 'Achievement',
    'hud.dock.learning': 'Learning',
    'xray.switch_case': 'เลือกเคส (8)',
    'xray.cr_angle': 'มุมหลอด CR',
    'hud.welcome_title': 'Welcome to Radiology!',
    'hud.welcome_body': 'มาฝึกเป็นนักรังสีเทคนิคกันเถอะ!',
    'sign.radiology': 'RADIOLOGY',
    'sign.xray_room': 'X-Ray Room →',
    'sign.ct_room': 'CT Room →',
    'sign.mri_room': 'MRI Room →',
    'sign.locked_department': 'ยังไม่เปิดให้เข้าฝึกในบทเรียนนี้',
    'xray.mission_title': 'Mission : Take a Chest X-Ray',
    'xray.verify_patient': 'VERIFY PATIENT',
    'xray.position': 'POSITION',
    'xray.collimate': 'COLLIMATE',
    'xray.image_preview': 'Image Preview',
    'xray.tip_title': 'Tip!',
    'xray.tip_default': 'Adjust kVp & mAs for good contrast!',
    'xray.mentor_prompt': 'Set the right technique and press EXPOSE! ♥',
    'xray.kvp': 'kVp',
    'xray.mas': 'mAs',
    'xray.sid': 'SID',
    'xray.expose': 'EXPOSE',
    'xray.back_hospital': '← กลับหน้าแผนกรังสีวิทยา',
    'xray.tab_patient': '1.ผู้ป่วย',
    'xray.tab_tube': '2.หลอด',
    'xray.tab_console': '3.คอนโซล',
    'xray.tip_hidden': '(ปิดการแสดงคำใบ้ชั่วคราวในเมนูตั้งค่า)',
    'xray.poster_title': 'RADIATION SAFETY',
    'xray.poster_bullets': 'Justify • Optimize • Limit',
    'save.corrupt_recovered': 'พบข้อมูลเซฟเสียหาย ระบบสำรองไฟล์เดิมและเริ่มโปรไฟล์ใหม่ให้แล้ว',
    'controls.hint': 'WASD / ลูกศร เดิน · E โต้ตอบ · Esc เมนู',
    'settings.title': 'การตั้งค่า',
    'settings.language': 'ภาษา',
    'settings.font_scale': 'ขนาดตัวอักษร (Font Scale):',
    'settings.font_normal': 'ปกติ',
    'settings.font_large': 'ใหญ่',
    'settings.reduced_motion': 'ลดแฟลช/แอนิเมชัน:',
    'settings.reset_save': 'รีเซ็ตข้อมูลเซฟ',
    'settings.reset_confirm_1': 'ต้องการลบความคืบหน้าทั้งหมดจริงหรือไม่?',
    'settings.reset_confirm_2': 'ยืนยันอีกครั้ง: ข้อมูลที่ถูกลบไม่สามารถกู้คืนได้',
    'common.close': 'ปิด',
    'common.back': 'กลับ',
    'common.confirm': 'ยืนยัน',
    'common.cancel': 'ยกเลิก',
  },
  en: {
    'app.title': 'RADTECH PIXEL',
    'app.subtitle': 'The X-Ray Chronicles',
    'app.safety_notice': 'SIMULATION ONLY · NOT FOR DIAGNOSIS OR CLINICAL USE',
    'app.rotate_prompt': 'Please rotate your device to landscape to play',
    'menu.new_game': 'New Game',
    'menu.confirm_new_game': 'Confirm Reset & Start New?',
    'menu.continue': 'Continue',
    'menu.settings': 'Settings',
    'hud.student_title': 'Radiography Student',
    'hud.main_mission': 'Main Mission',
    'hud.first_mission_text': 'Go to Radiology and accept your first case',
    'hud.hospital_map': 'Hospital Map',
    'hud.dock.bag': 'Bag',
    'hud.dock.character': 'Gear',
    'hud.dock.skills': 'Skills',
    'hud.dock.achievement': 'Achievement',
    'hud.dock.learning': 'Learning',
    'xray.switch_case': 'Cases (8)',
    'xray.cr_angle': 'CR Tube Angle',
    'hud.welcome_title': 'Welcome to Radiology!',
    'hud.welcome_body': "Let's become radiologic technologists!",
    'sign.radiology': 'RADIOLOGY',
    'sign.xray_room': 'X-Ray Room →',
    'sign.ct_room': 'CT Room →',
    'sign.mri_room': 'MRI Room →',
    'sign.locked_department': 'Locked — complete prerequisite progression to unlock',
    'xray.mission_title': 'Mission : Take a Chest X-Ray',
    'xray.verify_patient': 'VERIFY PATIENT',
    'xray.position': 'POSITION',
    'xray.collimate': 'COLLIMATE',
    'xray.image_preview': 'Image Preview',
    'xray.tip_title': 'Tip!',
    'xray.tip_default': 'Adjust kVp & mAs for good contrast!',
    'xray.mentor_prompt': 'Set the right technique and press EXPOSE! ♥',
    'xray.kvp': 'kVp',
    'xray.mas': 'mAs',
    'xray.sid': 'SID',
    'xray.expose': 'EXPOSE',
    'xray.back_hospital': '← Back to Radiology Wing',
    'xray.tab_patient': '1.Patient',
    'xray.tab_tube': '2.Tube',
    'xray.tab_console': '3.Console',
    'xray.tip_hidden': '(Hints hidden via Settings)',
    'xray.poster_title': 'RADIATION SAFETY',
    'xray.poster_bullets': 'Justify • Optimize • Limit',
    'save.corrupt_recovered': 'Corrupted save data detected. Backed up original data and initialized a clean save.',
    'controls.hint': 'WASD / Arrows Move · E Interact · Esc Menu',
    'settings.title': 'Settings',
    'settings.language': 'Language',
    'settings.font_scale': 'Text Font Scale:',
    'settings.font_normal': 'Normal',
    'settings.font_large': 'Large',
    'settings.reduced_motion': 'Reduced Motion:',
    'settings.reset_save': 'Reset Save Data',
    'settings.reset_confirm_1': 'Delete all progress and local save data?',
    'settings.reset_confirm_2': 'Confirm again: deleted save data cannot be restored',
    'common.close': 'Close',
    'common.back': 'Back',
    'common.confirm': 'Confirm',
    'common.cancel': 'Cancel',
  },
};

let activeLocale: Locale = 'th';

/** Sets the current UI localization locale. */
export function setLocale(locale: Locale): void {
  activeLocale = locale;
}

/** Returns the current UI localization locale. */
export function getLocale(): Locale {
  return activeLocale;
}

/** Resolves a translation key cleanly, substituting optional template tokens. */
export function t(key: string, params?: Record<string, string | number>): string {
  const dict = TRANSLATIONS[activeLocale] ?? TRANSLATIONS.th;
  let text = dict[key] ?? TRANSLATIONS.th[key] ?? key;
  if (params) {
    for (const [paramKey, val] of Object.entries(params)) {
      text = text.replaceAll(`{${paramKey}}`, String(val));
    }
  }
  return text;
}
