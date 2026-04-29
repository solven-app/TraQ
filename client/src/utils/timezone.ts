export interface TimezoneOption {
  id: string;
  label: string;
  region: string;
}

export const TIMEZONES: TimezoneOption[] = [
  { id: 'UTC', label: 'UTC (UTC+0)', region: 'UTC' },
  
  { id: 'America/New_York', label: 'New York (UTC-5)', region: 'Americas' },
  { id: 'America/Chicago', label: 'Chicago (UTC-6)', region: 'Americas' },
  { id: 'America/Denver', label: 'Denver (UTC-7)', region: 'Americas' },
  { id: 'America/Los_Angeles', label: 'Los Angeles (UTC-8)', region: 'Americas' },
  { id: 'America/Anchorage', label: 'Anchorage (UTC-9)', region: 'Americas' },
  { id: 'America/Toronto', label: 'Toronto (UTC-5)', region: 'Americas' },
  { id: 'America/Vancouver', label: 'Vancouver (UTC-8)', region: 'Americas' },
  { id: 'America/Mexico_City', label: 'Mexico City (UTC-6)', region: 'Americas' },
  { id: 'America/Phoenix', label: 'Phoenix (UTC-7)', region: 'Americas' },
  { id: 'America/Havana', label: 'Havana (UTC-5)', region: 'Americas' },
  { id: 'America/Bogota', label: 'Bogota (UTC-5)', region: 'Americas' },
  { id: 'America/Lima', label: 'Lima (UTC-5)', region: 'Americas' },
  { id: 'America/Santiago', label: 'Santiago (UTC-3)', region: 'Americas' },
  { id: 'America/Sao_Paulo', label: 'Sao Paulo (UTC-3)', region: 'Americas' },
  { id: 'America/Buenos_Aires', label: 'Buenos Aires (UTC-3)', region: 'Americas' },
  { id: 'America/Montevideo', label: 'Montevideo (UTC-3)', region: 'Americas' },
  { id: 'America/Caracas', label: 'Caracas (UTC-4)', region: 'Americas' },
  { id: 'America/Asuncion', label: 'Asuncion (UTC-4)', region: 'Americas' },
  { id: 'America/Jamaica', label: 'Jamaica (UTC-5)', region: 'Americas' },
  { id: 'America/Panama', label: 'Panama (UTC-5)', region: 'Americas' },
  { id: 'America/Costa_Rica', label: 'Costa Rica (UTC-6)', region: 'Americas' },
  { id: 'America/Guadalajara', label: 'Guadalajara (UTC-6)', region: 'Americas' },
  
  { id: 'Europe/London', label: 'London (UTC+0)', region: 'Europe' },
  { id: 'Europe/Paris', label: 'Paris (UTC+1)', region: 'Europe' },
  { id: 'Europe/Berlin', label: 'Berlin (UTC+1)', region: 'Europe' },
  { id: 'Europe/Rome', label: 'Rome (UTC+1)', region: 'Europe' },
  { id: 'Europe/Madrid', label: 'Madrid (UTC+1)', region: 'Europe' },
  { id: 'Europe/Amsterdam', label: 'Amsterdam (UTC+1)', region: 'Europe' },
  { id: 'Europe/Brussels', label: 'Brussels (UTC+1)', region: 'Europe' },
  { id: 'Europe/Vienna', label: 'Vienna (UTC+1)', region: 'Europe' },
  { id: 'Europe/Zurich', label: 'Zurich (UTC+1)', region: 'Europe' },
  { id: 'Europe/Stockholm', label: 'Stockholm (UTC+1)', region: 'Europe' },
  { id: 'Europe/Oslo', label: 'Oslo (UTC+1)', region: 'Europe' },
  { id: 'Europe/Copenhagen', label: 'Copenhagen (UTC+1)', region: 'Europe' },
  { id: 'Europe/Helsinki', label: 'Helsinki (UTC+2)', region: 'Europe' },
  { id: 'Europe/Athens', label: 'Athens (UTC+2)', region: 'Europe' },
  { id: 'Europe/Warsaw', label: 'Warsaw (UTC+1)', region: 'Europe' },
  { id: 'Europe/Prague', label: 'Prague (UTC+1)', region: 'Europe' },
  { id: 'Europe/Budapest', label: 'Budapest (UTC+1)', region: 'Europe' },
  { id: 'Europe/Bucharest', label: 'Bucharest (UTC+2)', region: 'Europe' },
  { id: 'Europe/Kiev', label: 'Kiev (UTC+2)', region: 'Europe' },
  { id: 'Europe/Moscow', label: 'Moscow (UTC+3)', region: 'Europe' },
  { id: 'Europe/Istanbul', label: 'Istanbul (UTC+3)', region: 'Europe' },
  { id: 'Europe/Dublin', label: 'Dublin (UTC+0)', region: 'Europe' },
  { id: 'Europe/Lisbon', label: 'Lisbon (UTC+0)', region: 'Europe' },
  { id: 'Europe/Athens', label: 'Athens (UTC+2)', region: 'Europe' },
  { id: 'Europe/Riga', label: 'Riga (UTC+2)', region: 'Europe' },
  { id: 'Europe/Vilnius', label: 'Vilnius (UTC+2)', region: 'Europe' },
  { id: 'Europe/Tallinn', label: 'Tallinn (UTC+2)', region: 'Europe' },
  { id: 'Europe/Sofia', label: 'Sofia (UTC+2)', region: 'Europe' },
  { id: 'Europe/Belgrade', label: 'Belgrade (UTC+1)', region: 'Europe' },
  { id: 'Europe/Zagreb', label: 'Zagreb (UTC+1)', region: 'Europe' },
  { id: 'Europe/Ljubljana', label: 'Ljubljana (UTC+1)', region: 'Europe' },
  { id: 'Europe/Bratislava', label: 'Bratislava (UTC+1)', region: 'Europe' },
  
  { id: 'Asia/Tokyo', label: 'Tokyo (UTC+9)', region: 'Asia' },
  { id: 'Asia/Seoul', label: 'Seoul (UTC+9)', region: 'Asia' },
  { id: 'Asia/Osaka', label: 'Osaka (UTC+9)', region: 'Asia' },
  { id: 'Asia/Shanghai', label: 'Shanghai (UTC+8)', region: 'Asia' },
  { id: 'Asia/Beijing', label: 'Beijing (UTC+8)', region: 'Asia' },
  { id: 'Asia/Hong_Kong', label: 'Hong Kong (UTC+8)', region: 'Asia' },
  { id: 'Asia/Taipei', label: 'Taipei (UTC+8)', region: 'Asia' },
  { id: 'Asia/Singapore', label: 'Singapore (UTC+8)', region: 'Asia' },
  { id: 'Asia/Kuala_Lumpur', label: 'Kuala Lumpur (UTC+8)', region: 'Asia' },
  { id: 'Asia/Manila', label: 'Manila (UTC+8)', region: 'Asia' },
  { id: 'Asia/Jakarta', label: 'Jakarta (UTC+7)', region: 'Asia' },
  { id: 'Asia/Bangkok', label: 'Bangkok (UTC+7)', region: 'Asia' },
  { id: 'Asia/Ho_Chi_Minh', label: 'Ho Chi Minh City (UTC+7)', region: 'Asia' },
  { id: 'Asia/Phnom_Penh', label: 'Phnom Penh (UTC+7)', region: 'Asia' },
  { id: 'Asia/Vientiane', label: 'Vientiane (UTC+7)', region: 'Asia' },
  { id: 'Asia/Baghdad', label: 'Baghdad (UTC+3)', region: 'Asia' },
  { id: 'Asia/Riyadh', label: 'Riyadh (UTC+3)', region: 'Asia' },
  { id: 'Asia/Dubai', label: 'Dubai (UTC+4)', region: 'Asia' },
  { id: 'Asia/Abu_Dhabi', label: 'Abu Dhabi (UTC+4)', region: 'Asia' },
  { id: 'Asia/Muscat', label: 'Muscat (UTC+4)', region: 'Asia' },
  { id: 'Asia/Doha', label: 'Doha (UTC+3)', region: 'Asia' },
  { id: 'Asia/Kuwait', label: 'Kuwait City (UTC+3)', region: 'Asia' },
  { id: 'Asia/Tehran', label: 'Tehran (UTC+3:30)', region: 'Asia' },
  { id: 'Asia/Kabul', label: 'Kabul (UTC+4:30)', region: 'Asia' },
  { id: 'Asia/Tashkent', label: 'Tashkent (UTC+5)', region: 'Asia' },
  { id: 'Asia/Almaty', label: 'Almaty (UTC+6)', region: 'Asia' },
  { id: 'Asia/Bishkek', label: 'Bishkek (UTC+6)', region: 'Asia' },
  { id: 'Asia/Dhaka', label: 'Dhaka (UTC+6)', region: 'Asia' },
  { id: 'Asia/Colombo', label: 'Colombo (UTC+5:30)', region: 'Asia' },
  { id: 'Asia/Kolkata', label: 'Kolkata (UTC+5:30)', region: 'Asia' },
  { id: 'Asia/Mumbai', label: 'Mumbai (UTC+5:30)', region: 'Asia' },
  { id: 'Asia/New_Delhi', label: 'New Delhi (UTC+5:30)', region: 'Asia' },
  { id: 'Asia/Kathmandu', label: 'Kathmandu (UTC+5:45)', region: 'Asia' },
  { id: 'Asia/Karachi', label: 'Karachi (UTC+5)', region: 'Asia' },
  { id: 'Asia/Lahore', label: 'Lahore (UTC+5)', region: 'Asia' },
  { id: 'Asia/Islamabad', label: 'Islamabad (UTC+5)', region: 'Asia' },
  { id: 'Asia/Yekaterinburg', label: 'Yekaterinburg (UTC+5)', region: 'Asia' },
  { id: 'Asia/Novosibirsk', label: 'Novosibirsk (UTC+7)', region: 'Asia' },
  { id: 'Asia/Krasnoyarsk', label: 'Krasnoyarsk (UTC+7)', region: 'Asia' },
  { id: 'Asia/Irkutsk', label: 'Irkutsk (UTC+8)', region: 'Asia' },
  { id: 'Asia/Yakutsk', label: 'Yakutsk (UTC+9)', region: 'Asia' },
  { id: 'Asia/Vladivostok', label: 'Vladivostok (UTC+10)', region: 'Asia' },
  { id: 'Asia/Magadan', label: 'Magadan (UTC+11)', region: 'Asia' },
  { id: 'Asia/Srednekolymsk', label: 'Srednekolymsk (UTC+11)', region: 'Asia' },
  { id: 'Asia/Kamchatka', label: 'Kamchatka (UTC+12)', region: 'Asia' },
  { id: 'Asia/Anadyr', label: 'Anadyr (UTC+12)', region: 'Asia' },
  { id: 'Asia/Perth', label: 'Perth (UTC+8)', region: 'Asia' },
  
  { id: 'Pacific/Sydney', label: 'Sydney (UTC+11)', region: 'Pacific' },
  { id: 'Pacific/Melbourne', label: 'Melbourne (UTC+11)', region: 'Pacific' },
  { id: 'Pacific/Brisbane', label: 'Brisbane (UTC+10)', region: 'Pacific' },
  { id: 'Pacific/Adelaide', label: 'Adelaide (UTC+10:30)', region: 'Pacific' },
  { id: 'Pacific/Hobart', label: 'Hobart (UTC+11)', region: 'Pacific' },
  { id: 'Pacific/Auckland', label: 'Auckland (UTC+13)', region: 'Pacific' },
  { id: 'Pacific/Wellington', label: 'Wellington (UTC+13)', region: 'Pacific' },
  { id: 'Pacific/Fiji', label: 'Fiji (UTC+12)', region: 'Pacific' },
  { id: 'Pacific/Tahiti', label: 'Tahiti (UTC-10)', region: 'Pacific' },
  { id: 'Pacific/Honolulu', label: 'Honolulu (UTC-10)', region: 'Pacific' },
  { id: 'Pacific/Guam', label: 'Guam (UTC+10)', region: 'Pacific' },
  { id: 'Pacific/Port_Moresby', label: 'Port Moresby (UTC+10)', region: 'Pacific' },
  { id: 'Pacific/Noumea', label: 'Noumea (UTC+11)', region: 'Pacific' },
  { id: 'Pacific/Suva', label: 'Suva (UTC+12)', region: 'Pacific' },
  { id: 'Pacific/Easter', label: 'Easter Island (UTC-5)', region: 'Pacific' },
  
  { id: 'Africa/Cairo', label: 'Cairo (UTC+2)', region: 'Africa' },
  { id: 'Africa/Johannesburg', label: 'Johannesburg (UTC+2)', region: 'Africa' },
  { id: 'Africa/Cape_Town', label: 'Cape Town (UTC+2)', region: 'Africa' },
  { id: 'Africa/Lagos', label: 'Lagos (UTC+1)', region: 'Africa' },
  { id: 'Africa/Nairobi', label: 'Nairobi (UTC+3)', region: 'Africa' },
  { id: 'Africa/Addis_Ababa', label: 'Addis Ababa (UTC+3)', region: 'Africa' },
  { id: 'Africa/Khartoum', label: 'Khartoum (UTC+2)', region: 'Africa' },
  { id: 'Africa/Dar_es_Salaam', label: 'Dar es Salaam (UTC+3)', region: 'Africa' },
  { id: 'Africa/Kampala', label: 'Kampala (UTC+3)', region: 'Africa' },
  { id: 'Africa/Kigali', label: 'Kigali (UTC+2)', region: 'Africa' },
  { id: 'Africa/Lusaka', label: 'Lusaka (UTC+2)', region: 'Africa' },
  { id: 'Africa/Harare', label: 'Harare (UTC+2)', region: 'Africa' },
  { id: 'Africa/Maputo', label: 'Maputo (UTC+2)', region: 'Africa' },
  { id: 'Africa/Accra', label: 'Accra (UTC+0)', region: 'Africa' },
  { id: 'Africa/Dakar', label: 'Dakar (UTC+0)', region: 'Africa' },
  { id: 'Africa/Casablanca', label: 'Casablanca (UTC+1)', region: 'Africa' },
  { id: 'Africa/Tunis', label: 'Tunis (UTC+1)', region: 'Africa' },
  { id: 'Africa/Algiers', label: 'Algiers (UTC+1)', region: 'Africa' },
  { id: 'Africa/Abuja', label: 'Abuja (UTC+1)', region: 'Africa' },
  
  { id: 'Indian/Maldives', label: 'Maldives (UTC+5)', region: 'Indian_Ocean' },
  { id: 'Indian/Mauritius', label: 'Mauritius (UTC+4)', region: 'Indian_Ocean' },
  { id: 'Indian/Reunion', label: 'Reunion (UTC+4)', region: 'Indian_Ocean' },
  { id: 'Indian/Seychelles', label: 'Seychelles (UTC+4)', region: 'Indian_Ocean' },
  
  { id: 'Atlantic/Reykjavik', label: 'Reykjavik (UTC+0)', region: 'Atlantic' },
  { id: 'Atlantic/Azores', label: 'Azores (UTC-1)', region: 'Atlantic' },
  { id: 'Atlantic/Canary', label: 'Canary Islands (UTC+0)', region: 'Atlantic' },
  { id: 'Atlantic/St_Helena', label: 'St. Helena (UTC+0)', region: 'Atlantic' },
  { id: 'Atlantic/South_Georgia', label: 'South Georgia (UTC-2)', region: 'Atlantic' },
];

export const TIMEZONE_REGIONS = ['UTC', 'Americas', 'Europe', 'Asia', 'Pacific', 'Africa', 'Indian_Ocean', 'Atlantic'];

export function getDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}

export function getTimezoneById(id: string): TimezoneOption | undefined {
  return TIMEZONES.find(tz => tz.id === id);
}

export function getTimezonesByRegion(region: string): TimezoneOption[] {
  return TIMEZONES.filter(tz => tz.region === region);
}

export function formatDateInTimezone(date: Date, timezone: string, formatStr: string = 'yyyy-MM-dd'): string {
  try {
    if (formatStr === 'd') {
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        day: 'numeric',
      });
      return formatter.format(date);
    }
    
    if (formatStr === 'MMMM yyyy') {
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        month: 'long',
        year: 'numeric',
      });
      return formatter.format(date);
    }
    
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    
    const parts = formatter.formatToParts(date);
    const getPart = (type: string) => parts.find(p => p.type === type)?.value || '';
    
    const year = getPart('year');
    const month = getPart('month');
    const day = getPart('day');
    const hour = getPart('hour');
    const minute = getPart('minute');
    const second = getPart('second');
    
    if (formatStr === 'yyyy-MM-dd') {
      return `${year}-${month}-${day}`;
    }
    
    if (formatStr === 'HH:mm:ss') {
      return `${hour}:${minute}:${second}`;
    }
    
    if (formatStr === 'MMMM d, yyyy') {
      const monthFormatter = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        month: 'long',
      });
      return `${monthFormatter.format(date)} ${day}, ${year}`;
    }
    
    if (formatStr === 'MMM d, yyyy') {
      const monthFormatter = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        month: 'short',
      });
      return `${monthFormatter.format(date)} ${day}, ${year}`;
    }
    
    return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
  } catch {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}

export function getTodayInTimezone(timezone: string): string {
  return formatDateInTimezone(new Date(), timezone, 'yyyy-MM-dd');
}

export function isValidTimezone(tz: string): boolean {
  return TIMEZONES.some(t => t.id === tz);
}

export function getTimezoneLabel(tz: string): string {
  const found = getTimezoneById(tz);
  return found ? found.label : tz;
}

export function getTodayInUserTimezone(timezone: string): string {
  return formatDateInTimezone(new Date(), timezone);
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const date = new Date(dateStr + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function dateStringToDate(dateStr: string): Date {
  return new Date(dateStr + 'T12:00:00Z');
}

export function parseDateString(dateStr: string): { year: number; month: number; day: number } {
  const [year, month, day] = dateStr.split('-').map(Number);
  return { year, month, day };
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function getFirstDayOfMonth(year: number, month: number): number {
  return new Date(year, month - 1, 1).getDay();
}

export function isTodayInTimezone(dateStr: string, timezone: string): boolean {
  return dateStr === getTodayInUserTimezone(timezone);
}

export function getCalendarDays(year: number, month: number): string[] {
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);
  const days: string[] = [];
  
  for (let i = 0; i < firstDay; i++) {
    days.push('');
  }
  
  for (let day = 1; day <= daysInMonth; day++) {
    days.push(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
  }
  
  return days;
}

export interface TimeDisplay {
  dayName: string;
  dateFull: string;
  time: string;
  hours: number;
  minutes: number;
  seconds: number;
}

export function getTimeInTimezone(timezone: string): TimeDisplay {
  const now = new Date();
  
  const dayFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'long',
  });
  
  const dateFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  
  const timeFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  
  const hour12Formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: 'numeric',
    hour12: false,
  });
  
  const minuteFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    minute: '2-digit',
    hour12: false,
  });
  
  const secondFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    second: '2-digit',
    hour12: false,
  });
  
  return {
    dayName: dayFormatter.format(now),
    dateFull: dateFormatter.format(now),
    time: timeFormatter.format(now),
    hours: parseInt(hour12Formatter.format(now), 10),
    minutes: parseInt(minuteFormatter.format(now), 10),
    seconds: parseInt(secondFormatter.format(now), 10),
  };
}
