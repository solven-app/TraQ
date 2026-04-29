import { useState, useMemo } from 'react';
import { Globe, Search, Check, Monitor } from 'lucide-react';
import { TIMEZONES, TIMEZONE_REGIONS, getTimezoneById, getDeviceTimezone, type TimezoneOption } from '../utils/timezone';

interface TimezoneModalProps {
  onConfirm: (timezone: string) => void;
  isRegistration?: boolean;
}

export default function TimezoneModal({ onConfirm, isRegistration }: TimezoneModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTimezone, setSelectedTimezone] = useState<string | null>(null);
  const deviceTimezone = getDeviceTimezone();
  const deviceTzInfo = getTimezoneById(deviceTimezone);

  const filteredTimezones = useMemo(() => {
    if (!searchQuery.trim()) {
      return TIMEZONES;
    }
    const query = searchQuery.toLowerCase();
    return TIMEZONES.filter(
      tz => tz.label.toLowerCase().includes(query) || tz.id.toLowerCase().includes(query)
    );
  }, [searchQuery]);

  const groupedTimezones = useMemo(() => {
    const groups: Record<string, TimezoneOption[]> = {};
    for (const region of TIMEZONE_REGIONS) {
      const items = filteredTimezones.filter(tz => tz.region === region);
      if (items.length > 0) {
        groups[region] = items;
      }
    }
    return groups;
  }, [filteredTimezones]);

  const handleConfirm = () => {
    if (selectedTimezone) {
      onConfirm(selectedTimezone);
    }
  };

  return (
    <div className="timezone-modal-overlay">
      <div className="timezone-modal">
        <div className="timezone-modal-header">
          <div className="timezone-modal-icon">
            <Globe size={32} />
          </div>
          <h2>{isRegistration ? 'Almost done!' : 'Select Your Timezone'}</h2>
          <p>{isRegistration ? 'Last step - choose your timezone' : 'Choose your timezone for accurate date tracking'}</p>
        </div>

        <div className="timezone-device-note">
          <Monitor size={16} />
          <span>Your device timezone: <strong>{deviceTzInfo?.label || deviceTimezone}</strong></span>
        </div>

        <div className="timezone-search">
          <Search size={18} className="timezone-search-icon" />
          <input
            type="text"
            placeholder="Search timezone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
          />
        </div>

        <div className="timezone-list-container">
          {Object.entries(groupedTimezones).map(([region, timezones]) => (
            <div key={region} className="timezone-region-group">
              <div className="timezone-region-label">{region}</div>
              {timezones.map((tz) => (
                <button
                  key={tz.id}
                  type="button"
                  className={`timezone-option ${selectedTimezone === tz.id ? 'selected' : ''} ${tz.id === deviceTimezone ? 'is-device' : ''}`}
                  onClick={() => setSelectedTimezone(tz.id)}
                >
                  <span className="timezone-option-label">{tz.label}</span>
                  {selectedTimezone === tz.id && (
                    <span className="timezone-option-check">
                      <Check size={16} />
                    </span>
                  )}
                  {tz.id === deviceTimezone && (
                    <span className="timezone-device-badge">Your device</span>
                  )}
                </button>
              ))}
            </div>
          ))}
          {filteredTimezones.length === 0 && (
            <div className="timezone-no-results">No timezones found</div>
          )}
        </div>

        <div className="timezone-modal-footer">
          <button
            className="btn btn-primary btn-lg"
            onClick={handleConfirm}
            disabled={!selectedTimezone}
          >
            {isRegistration ? 'Complete Setup' : 'Confirm Timezone'}
          </button>
        </div>
      </div>
    </div>
  );
}
