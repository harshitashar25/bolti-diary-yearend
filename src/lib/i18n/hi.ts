// Phrase bank (Devanagari). Audio ids map to public/audio/<id>.wav when generated.
export const PHRASES: Record<string, string> = {
  welcome: "नमस्ते। आज का काम देखिए।",
  listen_cue: "बोलिए, मैं सुन रही हूँ।",
  q_temp: "बच्चे का तापमान कितना था?",
  q_weight: "बच्चे का वज़न कितना है?",
  q_feeding: "क्या बच्चा ठीक से दूध पी रहा है?",
  q_breathing: "क्या बच्चे की साँस तेज़ चल रही है?",
  q_sweep: "क्या बच्चे को झटके, पीलापन, नाभि में मवाद, सुस्ती, या छाती धँसना – इनमें से कुछ है?",
  q_unit: "यह फ़ारेनहाइट था या सेल्सियस?",
  q_bp: "गर्भवती का बीपी कितना आया?",
  q_months: "कितने महीने का गर्भ है?",
  q_headache: "क्या तेज़ सिर दर्द या धुंधला दिखना है?",
  q_bleeding: "क्या कोई खून आ रहा है?",
  q_swelling: "क्या चेहरे या हाथों पर सूजन है?",
  noise: "पीछे शोर ज़्यादा है, फ़ोन मुँह के पास लाकर दोबारा बोलिए।",
  d_who: "यह किसके घर की विज़िट थी?",
  confirm_prompt: "यह सही है? हाँ या बदलें बोलिए।",
  alert_temp: "ख़तरा! बच्चे का तापमान ठीक नहीं है। एएनएम को आज ही बताएँ।",
  alert_weight: "ख़तरा! बच्चे का वज़न बहुत कम है। एएनएम को आज ही बताएँ।",
  alert_feeding: "ख़तरा! बच्चा दूध नहीं पी रहा। एएनएम को आज ही बताएँ।",
  alert_breathing: "ख़तरा! बच्चे की साँस तेज़ है। एएनएम को आज ही बताएँ।",
  alert_convulsion: "ख़तरा! बच्चे को झटके आ रहे हैं। एएनएम को आज ही बताएँ।",
  alert_jaundice: "ख़तरा! बच्चे के हाथ-पैर पीले हैं। एएनएम को आज ही बताएँ।",
  alert_cord: "ख़तरा! नाभि में मवाद या लाली है। एएनएम को आज ही बताएँ।",
  alert_chest: "ख़तरा! बच्चे की छाती अंदर धँस रही है। एएनएम को आज ही बताएँ।",
  alert_lethargy: "ख़तरा! बच्चा सुस्त या ढीला है। एएनएम को आज ही बताएँ।",
  alert_preg_headache: "ख़तरा! गर्भवती को तेज़ सिर दर्द या धुंधला दिख रहा है। एएनएम को आज ही बताएँ।",
  alert_preg_bleeding: "ख़तरा! गर्भवती को खून आ रहा है। एएनएम को आज ही बताएँ।",
  alert_preg_swelling: "ख़तरा! चेहरे या हाथों पर सूजन है। एएनएम को आज ही बताएँ।",
  alert_preg_bp: "ख़तरा! बीपी ज़्यादा है। एएनएम को आज ही बताएँ।",
  alert_fetal: "ख़तरा! पेट में बच्चे की हलचल कम है। एएनएम को आज ही बताएँ।",
};

export const ALERT_ACTION = "एएनएम को आज ही बताएँ / रेफ़र करें";
export const DISCLAIMER =
  "Alert limits are for demonstration. Before real use they must be checked against the official HBNC and ANC guidelines.";

export const ENUM_HI: Record<string, string> = {
  feeding_well: "ठीक से पी रहा",
  poor: "कम पी रहा",
  not_feeding: "नहीं पी रहा",
  normal: "सामान्य",
  reduced: "कम",
  absent: "नहीं",
};

export const SWEEP_CHIPS: { fieldId: string; labelHi: string; labelEn: string }[] = [
  { fieldId: "convulsions", labelHi: "झटके", labelEn: "Fits" },
  { fieldId: "yellow_palms_soles", labelHi: "पीलापन", labelEn: "Yellow" },
  { fieldId: "umbilical_pus_redness", labelHi: "नाभि में मवाद", labelEn: "Pus at navel" },
  { fieldId: "lethargy_or_limp", labelHi: "सुस्ती", labelEn: "Limp or drowsy" },
  { fieldId: "chest_indrawing", labelHi: "छाती धँसना", labelEn: "Chest sinking in" },
];

/** English wording of the questions, for the screen only. */
export const QUESTIONS_EN: Record<string, string> = {
  q_temp: "What was the baby's temperature?",
  q_weight: "What does the baby weigh?",
  q_feeding: "Is the baby feeding well?",
  q_breathing: "Is the baby breathing fast?",
  q_sweep: "Fits, yellowness, pus at the navel, drowsiness or the chest sinking in: is there any of these?",
  q_unit: "Was that Fahrenheit or Celsius?",
  q_bp: "What was her blood pressure?",
  q_months: "How many months pregnant is she?",
  q_headache: "Does she have a severe headache or blurred vision?",
  q_bleeding: "Is there any bleeding?",
  q_swelling: "Is there swelling on her face or hands?",
};

export const ENUM_EN: Record<string, string> = {
  feeding_well: "Feeding well",
  poor: "Feeding less",
  not_feeding: "Not feeding",
  normal: "Normal",
  reduced: "Reduced",
  absent: "Absent",
};
