import { createContext, useContext, useState, useEffect } from "react";
import { t } from "../utils/i18n";

const LanguageContext = createContext();

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(localStorage.getItem("hb_lang") || "en");

  const changeLanguage = (newLang) => {
    setLang(newLang);
    localStorage.setItem("hb_lang", newLang);
  };

  const translate = (key) => t(key, lang);

  return (
    <LanguageContext.Provider value={{ lang, changeLanguage, t: translate }}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useLanguage = () => useContext(LanguageContext);
