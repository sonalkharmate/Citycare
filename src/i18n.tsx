import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "mr", label: "मराठी" },
  { code: "ta", label: "தமிழ்" },
  { code: "bn", label: "বাংলা" },
  { code: "kn", label: "ಕನ್ನಡ" },
] as const;

type Lang = (typeof LANGUAGES)[number]["code"];

const en: Record<string, string> = {
  "nav.home": "Home",
  "nav.map": "City Map",
  "nav.how": "How It Works",
  "nav.community": "Community",
  "nav.login": "Sign In",
  "nav.signup": "Sign Up",
  "nav.dashboard": "Dashboard",
  "nav.logout": "Sign Out",
  "hero.badge": "Civic intelligence for Indian cities",
  "hero.title": "A Cleaner, Greener and Safer City – Together.",
  "hero.subtitle":
    "CityCare connects citizens with the departments that keep our cities running. Report a civic problem, follow every step of its resolution, and see real change in your neighbourhood.",
  "hero.report": "Report an Issue",
  "hero.explore": "Explore City Map",
  "hero.trust": "Verified municipal workflows · Transparent tracking · Public accountability",
  "stats.reported": "Issues reported",
  "stats.resolved": "Issues resolved",
  "stats.pending": "In progress",
  "stats.cities": "Cities covered",
  "how.title": "How It Works",
  "how.subtitle": "Three steps between a problem on your street and a resolved civic issue.",
  "how.step1.title": "Report",
  "how.step1.desc": "Describe the problem, add a photo, video or voice note, and drop a precise pin on the city map.",
  "how.step2.title": "Track",
  "how.step2.desc": "Every report gets a unique ID and a public timeline. Watch it move from review to assignment to field work.",
  "how.step3.title": "See Change",
  "how.step3.desc": "Departments upload resolution evidence. Citizens confirm the fix or reopen the issue if the work is incomplete.",
  "map.title": "See what your city is working on",
  "map.subtitle": "Live civic issues mapped from real reports. Filter by category, status and priority.",
  "community.title": "Community",
  "footer.about": "About",
  "footer.contact": "Contact",
  "footer.privacy": "Privacy Policy",
  "footer.tagline": "Together for Better Cities.",
  "common.loading": "Loading…",
  "common.save": "Save changes",
  "common.cancel": "Cancel",
  "common.submit": "Submit",
  "common.search": "Search",
  "common.all": "All",
  "common.viewAll": "View all",
  "common.back": "Back",
  "common.optional": "optional",
  "status.submitted": "Submitted",
  "status.under_review": "Under Review",
  "status.assigned": "Assigned",
  "status.in_progress": "In Progress",
  "status.resolved": "Resolved",
  "status.reopened": "Reopened",
};

type Dict = Record<string, string>;

const hi: Dict = {
  "nav.home": "होम",
  "nav.map": "शहर का नक्शा",
  "nav.how": "यह कैसे काम करता है",
  "nav.community": "समुदाय",
  "nav.login": "साइन इन",
  "nav.signup": "पंजीकरण",
  "nav.dashboard": "डैशबोर्ड",
  "nav.logout": "साइन आउट",
  "hero.badge": "भारतीय शहरों के लिए नागरिक बुद्धिमत्ता",
  "hero.title": "एक स्वच्छ, हरा-भरा और सुरक्षित शहर – साथ मिलकर।",
  "hero.subtitle":
    "सिटीकेयर नागरिकों को उन विभागों से जोड़ता है जो हमारे शहरों को चलाते हैं। समस्या दर्ज करें, उसके समाधान का हर चरण देखें और अपने मोहल्ले में बदलाव देखें।",
  "hero.report": "समस्या दर्ज करें",
  "hero.explore": "शहर का नक्शा देखें",
  "stats.reported": "दर्ज समस्याएँ",
  "stats.resolved": "हल की गई समस्याएँ",
  "stats.pending": "प्रगति में",
  "stats.cities": "शामिल शहर",
  "how.title": "यह कैसे काम करता है",
  "how.step1.title": "रिपोर्ट करें",
  "how.step1.desc": "समस्या बताएं, फोटो, वीडियो या वॉइस नोट जोड़ें और नक्शे पर सटीक स्थान चुनें।",
  "how.step2.title": "ट्रैक करें",
  "how.step2.desc": "हर रिपोर्ट को एक यूनिक आईडी और सार्वजनिक टाइमलाइन मिलती है।",
  "how.step3.title": "बदलाव देखें",
  "how.step3.desc": "विभाग समाधान का प्रमाण अपलोड करते हैं। नागरिक पुष्टि करते हैं या मामला फिर खोलते हैं।",
  "common.loading": "लोड हो रहा है…",
  "common.save": "सहेजें",
  "common.cancel": "रद्द करें",
  "common.submit": "जमा करें",
  "common.all": "सभी",
  "status.submitted": "जमा किया गया",
  "status.under_review": "समीक्षा में",
  "status.assigned": "सौंपा गया",
  "status.in_progress": "कार्य प्रगति पर",
  "status.resolved": "हल हुआ",
  "status.reopened": "पुनः खोला गया",
};

const mr: Dict = {
  "nav.home": "मुख्यपृष्ठ",
  "nav.map": "शहर नकाशा",
  "nav.how": "हे कसे चालते",
  "nav.community": "समुदाय",
  "nav.login": "साइन इन",
  "nav.signup": "नोंदणी",
  "nav.dashboard": "डॅशबोर्ड",
  "hero.title": "स्वच्छ, हिरवे आणि सुरक्षित शहर – एकत्र.",
  "hero.report": "समस्या नोंदवा",
  "hero.explore": "शहर नकाशा पहा",
  "stats.reported": "नोंदवलेल्या तक्रारी",
  "stats.resolved": "निकाली काढलेल्या",
  "stats.pending": "प्रगतीत",
  "status.submitted": "सादर",
  "status.under_review": "तपासणीत",
  "status.assigned": "नियुक्त",
  "status.in_progress": "काम सुरू",
  "status.resolved": "निकाली",
  "status.reopened": "पुन्हा उघडले",
};

const ta: Dict = {
  "nav.home": "முகப்பு",
  "nav.map": "நகர வரைபடம்",
  "nav.how": "இது எப்படி வேலை செய்கிறது",
  "nav.community": "சமூகம்",
  "nav.login": "உள்நுழை",
  "nav.signup": "பதிவு",
  "nav.dashboard": "டாஷ்போர்டு",
  "hero.title": "தூய்மையான, பசுமையான, பாதுகாப்பான நகரம் – ஒன்றாக.",
  "hero.report": "பிரச்சனையை பதிவு செய்",
  "hero.explore": "நகர வரைபடம்",
  "stats.reported": "பதிவான பிரச்சனைகள்",
  "stats.resolved": "தீர்க்கப்பட்டவை",
  "stats.pending": "நடைபெறுகிறது",
  "status.submitted": "சமர்ப்பிக்கப்பட்டது",
  "status.under_review": "பரிசீலனையில்",
  "status.assigned": "ஒதுக்கப்பட்டது",
  "status.in_progress": "நடைபெறுகிறது",
  "status.resolved": "தீர்க்கப்பட்டது",
  "status.reopened": "மீண்டும் திறக்கப்பட்டது",
};

const bn: Dict = {
  "nav.home": "হোম",
  "nav.map": "শহরের মানচিত্র",
  "nav.how": "কীভাবে কাজ করে",
  "nav.community": "কমিউনিটি",
  "nav.login": "সাইন ইন",
  "nav.signup": "নিবন্ধন",
  "nav.dashboard": "ড্যাশবোর্ড",
  "hero.title": "একটি পরিচ্ছন্ন, সবুজ ও নিরাপদ শহর – একসাথে।",
  "hero.report": "সমস্যা জানান",
  "hero.explore": "শহরের মানচিত্র",
  "stats.reported": "জানানো সমস্যা",
  "stats.resolved": "সমাধান হয়েছে",
  "stats.pending": "চলমান",
  "status.submitted": "জমা দেওয়া হয়েছে",
  "status.under_review": "পর্যালোচনায়",
  "status.assigned": "বরাদ্দ",
  "status.in_progress": "কাজ চলছে",
  "status.resolved": "সমাধান হয়েছে",
  "status.reopened": "পুনরায় খোলা",
};

const kn: Dict = {
  "nav.home": "ಮುಖಪುಟ",
  "nav.map": "ನಗರ ನಕ್ಷೆ",
  "nav.how": "ಇದು ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ",
  "nav.community": "ಸಮುದಾಯ",
  "nav.login": "ಸೈನ್ ಇನ್",
  "nav.signup": "ನೋಂದಣಿ",
  "nav.dashboard": "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
  "hero.title": "ಸ್ವಚ್ಛ, ಹಸಿರು ಮತ್ತು ಸುರಕ್ಷಿತ ನಗರ – ಒಟ್ಟಿಗೆ.",
  "hero.report": "ಸಮಸ್ಯೆ ದಾಖಲಿಸಿ",
  "hero.explore": "ನಗರ ನಕ್ಷೆ",
  "stats.reported": "ದಾಖಲಾದ ಸಮಸ್ಯೆಗಳು",
  "stats.resolved": "ಪರಿಹರಿಸಲಾಗಿದೆ",
  "stats.pending": "ಪ್ರಗತಿಯಲ್ಲಿ",
  "status.submitted": "ಸಲ್ಲಿಸಲಾಗಿದೆ",
  "status.under_review": "ಪರಿಶೀಲನೆಯಲ್ಲಿ",
  "status.assigned": "ನಿಯೋಜಿಸಲಾಗಿದೆ",
  "status.in_progress": "ಕೆಲಸ ನಡೆಯುತ್ತಿದೆ",
  "status.resolved": "ಪರಿಹರಿಸಲಾಗಿದೆ",
  "status.reopened": "ಮರುತೆರೆಯಲಾಗಿದೆ",
};

const DICTS: Record<Lang, Dict> = { en, hi, mr, ta, bn, kn };

type I18nContextValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem("cc-language");
    return (LANGUAGES.find((l) => l.code === saved)?.code ?? "en") as Lang;
  });

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    localStorage.setItem("cc-language", next);
    setLangState(next);
  }, []);

  const t = useCallback((key: string) => DICTS[lang]?.[key] ?? en[key] ?? key, [lang]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}
