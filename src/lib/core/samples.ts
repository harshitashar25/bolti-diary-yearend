// Invented visit notes for the practice team. Only the script is prepared: Bulbul speaks it, then Saaras,
// 105B and Prism process that audio live, exactly like a microphone recording.
import type { Lang } from "@/lib/i18n/langs";

export interface Sample {
  id: string;
  lang: Lang;
  hi: string;
  en: string;
  script: string;
}

export const SAMPLES: Sample[] = [
  {
    id: "newborn-hi",
    lang: "hi-IN",
    hi: "सात दिन का शिशु, सुनीता के घर",
    en: "Hindi: 7-day-old baby at Sunita's house",
    script:
      "वार्ड तीन वाली सुनीता के घर गई। बच्चा सात दिन का है। वज़न दो पॉइंट तीन किलो है। दूध ठीक से पी रहा है। साँस तेज़ नहीं है। झटके नहीं आए। पीलापन नहीं है। नाभि में मवाद नहीं है। बच्चा सुस्त नहीं है। छाती नहीं धँस रही। शरीर थोड़ा गरम लग रहा था।",
  },
  {
    id: "pregnant-hi",
    lang: "hi-IN",
    hi: "मीना, आठ महीने की गर्भवती",
    en: "Hindi: Meena, 8 months pregnant",
    script:
      "आज वार्ड दो में मीना से मिली। आठ महीने का गर्भ है। बीपी एक सौ पचास बटा पंचानवे आया। कल रात से तेज़ सिर दर्द है। धुंधला नहीं दिख रहा। खून नहीं आ रहा। चेहरे पर सूजन है। आयरन की गोली खा रही है।",
  },
  {
    id: "newborn-ta",
    lang: "ta-IN",
    hi: "तमिल में: पूजा का तीन दिन का शिशु",
    en: "Tamil: Pooja's 3-day-old baby",
    script:
      "இன்று வார்டு ஒன்றில் உள்ள பூஜா வீட்டிற்குச் சென்றேன். குழந்தைக்கு மூன்று நாள் ஆகிறது. எடை இரண்டு புள்ளி எட்டு கிலோ. குழந்தை நன்றாகப் பால் குடிக்கிறது. உடல் வெப்பம் முப்பத்தேழு டிகிரி. குழந்தை வேகமாக மூச்சு விடுகிறது. வலிப்பு இல்லை.",
  },
  {
    id: "newborn-bn",
    lang: "bn-IN",
    hi: "बांग्ला में: रेखा का बीस दिन का शिशु",
    en: "Bengali: Rekha's 20-day-old baby",
    script:
      "আজ চার নম্বর ওয়ার্ডে রেখার বাড়ি গিয়েছিলাম। বাচ্চার বয়স কুড়ি দিন। ওজন তিন কেজি। বাচ্চা ভালো করে দুধ খাচ্ছে। তাপমাত্রা সাঁইত্রিশ ডিগ্রি। শ্বাস দ্রুত নয়। খিঁচুনি হয়নি। নাভিতে পুঁজ নেই।",
  },
];
