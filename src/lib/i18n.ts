import i18n from "i18next";
import { initReactI18next } from "react-i18next";

const resources = {
  en: {
    translation: {
      "Citizen Desk": "Citizen Desk",
      Overview: "Overview",
      "Live Map": "Live Map",
      "File Report": "File Report",
      "My Reports": "My Reports",
      Analytics: "Analytics",
      Dispatch: "Dispatch",
      Settings: "Settings",
      "Workspace Preferences": "Workspace Preferences",
      "Settings & Account": "Settings & Account",
      "Sign Out": "Sign Out",
      Appearance: "Appearance",
      "Switch between warm travertine daylight and obsidian dusk.":
        "Switch between warm travertine daylight and obsidian dusk.",
      Light: "Light",
      Dark: "Dark",
      System: "System",
      "Interface Language": "Interface Language",
      "Choose your preferred display locale.":
        "Choose your preferred display locale.",
    },
  },
  hi: {
    translation: {
      "Citizen Desk": "सिटिज़न डेस्क",
      Overview: "अवलोकन",
      "Live Map": "लाइव मैप",
      "File Report": "रिपोर्ट दर्ज करें",
      "My Reports": "मेरी रिपोर्ट",
      Analytics: "विश्लेषण",
      Dispatch: "डिस्पैच",
      Settings: "सेटिंग्स",
      "Workspace Preferences": "वर्कस्पेस प्राथमिकताएँ",
      "Settings & Account": "सेटिंग्स और खाता",
      "Sign Out": "लॉग आउट",
      Appearance: "दिखावट",
      "Switch between warm travertine daylight and obsidian dusk.":
        "लाइट, डार्क और सिस्टम थीम के बीच स्विच करें।",
      Light: "लाइट",
      Dark: "डार्क",
      System: "सिस्टम",
      "Interface Language": "इंटरफ़ेस भाषा",
      "Choose your preferred display locale.":
        "अपनी पसंदीदा प्रदर्शन भाषा चुनें।",
    },
  },
  kn: {
    translation: {
      "Citizen Desk": "ಸಿಟಿಜನ್ ಡೆಸ್ಕ್",
      Overview: "ಅವಲೋಕನ",
      "Live Map": "ಲೈವ್ ನಕ್ಷೆ",
      "File Report": "ದೂರು ಸಲ್ಲಿಸಿ",
      "My Reports": "ನನ್ನ ದೂರುಗಳು",
      Analytics: "ವಿಶ್ಲೇಷಣೆ",
      Dispatch: "ರವಾನೆ",
      Settings: "ಸೆಟ್ಟಿಂಗ್‌ಗಳು",
      "Workspace Preferences": "ಕಾರ್ಯಸ್ಥಳದ ಆದ್ಯತೆಗಳು",
      "Settings & Account": "ಸೆಟ್ಟಿಂಗ್‌ಗಳು ಮತ್ತು ಖಾತೆ",
      "Sign Out": "ಸೈನ್ ಔಟ್",
      Appearance: "ಗೋಚರತೆ",
      "Switch between warm travertine daylight and obsidian dusk.":
        "ಲೈಟ್, ಡಾರ್ಕ್ ಮತ್ತು ಸಿಸ್ಟಮ್ ಥೀಮ್ ನಡುವೆ ಬದಲಾಯಿಸಿ.",
      Light: "ಲೈಟ್",
      Dark: "ಡಾರ್ಕ್",
      System: "ಸಿಸ್ಟಮ್",
      "Interface Language": "ಇಂಟರ್ಫೇಸ್ ಭಾಷೆ",
      "Choose your preferred display locale.":
        "ನಿಮ್ಮ ಆದ್ಯತೆಯ ಪ್ರದರ್ಶನ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.",
    },
  },
  ta: {
    translation: {
      "Citizen Desk": "சிட்டிசன் டெஸ்க்",
      Overview: "கண்ணோட்டம்",
      "Live Map": "நேரடி வரைபடம்",
      "File Report": "புகார் அளி",
      "My Reports": "என் புகார்கள்",
      Analytics: "பகுப்பாய்வு",
      Dispatch: "அனுப்புதல்",
      Settings: "அமைப்புகள்",
      "Workspace Preferences": "பணியிட விருப்பங்கள்",
      "Settings & Account": "அமைப்புகள் மற்றும் கணக்கு",
      "Sign Out": "வெளியேறு",
      Appearance: "தோற்றம்",
      "Switch between warm travertine daylight and obsidian dusk.":
        "ஒளி, இருண்ட மற்றும் கணினி தீம்களுக்கு இடையே மாற்றவும்.",
      Light: "ஒளி",
      Dark: "இருள்",
      System: "கணினி",
      "Interface Language": "பயன்பாட்டு மொழி",
      "Choose your preferred display locale.":
        "உங்களுக்கு விருப்பமான மொழியைத் தேர்ந்தெடுக்கவும்.",
    },
  },
};

let initialLang = "en";
try {
  initialLang = localStorage.getItem("i18nextLng") || "en";
} catch {
  // ignore storage errors
}

i18n.use(initReactI18next).init({
  resources,
  lng: initialLang,
  fallbackLng: "en",
  interpolation: {
    escapeValue: false,
  },
});

i18n.on("languageChanged", (lng) => {
  try {
    localStorage.setItem("i18nextLng", lng);
  } catch {
    // ignore storage errors
  }
});

export default i18n;
