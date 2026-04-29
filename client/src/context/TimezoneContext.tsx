import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { getDeviceTimezone, getTodayInTimezone, formatDateInTimezone, isValidTimezone } from '../utils/timezone';

interface TimezoneContextType {
  timezone: string;
  setTimezone: (tz: string) => void;
  saveTimezone: (tz: string) => Promise<void>;
  todayString: string;
  formatDate: (date: Date, formatStr?: string) => string;
  loading: boolean;
}

const TimezoneContext = createContext<TimezoneContextType | undefined>(undefined);

const API_URL = 'http://localhost:3001/api';

export function TimezoneProvider({ children }: { children: ReactNode }) {
  const [timezone, setTimezoneState] = useState<string>('UTC');
  const [loading, setLoading] = useState(true);

  const loadTimezone = async () => {
    try {
      const res = await fetch(`${API_URL}/user`, { credentials: 'include' });
      const user = await res.json();
      
      if (user.timezone && isValidTimezone(user.timezone)) {
        setTimezoneState(user.timezone);
      } else {
        const deviceTz = getDeviceTimezone();
        setTimezoneState(deviceTz);
        if (!user.id) {
          return;
        }
        await fetch(`${API_URL}/user/timezone`, {
        credentials: 'include',
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ timezone: deviceTz }),
        });
      }
    } catch (error) {
      console.error('Failed to load timezone, using device default:', error);
      setTimezoneState(getDeviceTimezone());
    }
    setLoading(false);
  };

  useEffect(() => {
    loadTimezone();
  }, []);

  const saveTimezone = async (tz: string) => {
    try {
      await fetch(`${API_URL}/user/timezone`, {
        credentials: 'include',
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timezone: tz }),
      });
      setTimezoneState(tz);
    } catch (error) {
      console.error('Failed to save timezone:', error);
      throw error;
    }
  };

  const setTimezone = (tz: string) => {
    setTimezoneState(tz);
  };

  const todayString = getTodayInTimezone(timezone);

  const formatDate = (date: Date, formatStr: string = 'yyyy-MM-dd'): string => {
    return formatDateInTimezone(date, timezone, formatStr);
  };

  return (
    <TimezoneContext.Provider value={{ timezone, setTimezone, saveTimezone, todayString, formatDate, loading }}>
      {children}
    </TimezoneContext.Provider>
  );
}

export function useTimezone() {
  const context = useContext(TimezoneContext);
  if (context === undefined) {
    throw new Error('useTimezone must be used within a TimezoneProvider');
  }
  return context;
}
