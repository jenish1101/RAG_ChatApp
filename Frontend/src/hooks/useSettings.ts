import { useEffect, useState } from "react";
import {
  emptyCredentials,
  emptyProfile,
  loadCredentials,
  loadProfile,
  saveCredentials,
  saveProfile,
} from "../storage/settingsStorage";
import type { UserCredentials, UserProfile } from "../types";

export function useSettings() {
  const [profile, setProfile] = useState<UserProfile>(emptyProfile);
  const [credentials, setCredentials] = useState<UserCredentials>(emptyCredentials);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [storedProfile, storedCredentials] = await Promise.all([
        loadProfile(),
        loadCredentials(),
      ]);
      if (cancelled) return;
      setProfile(storedProfile);
      setCredentials(storedCredentials);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function saveSettings(nextProfile: UserProfile, nextCredentials: UserCredentials) {
    setProfile(nextProfile);
    setCredentials(nextCredentials);
    void saveProfile(nextProfile);
    void saveCredentials(nextCredentials);
    setSettingsOpen(false);
  }

  return {
    profile,
    credentials,
    settingsOpen,
    setSettingsOpen,
    saveSettings,
  };
}
