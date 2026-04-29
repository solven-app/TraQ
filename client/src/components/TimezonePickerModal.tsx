import { useState, useMemo } from 'react';
import { Globe, Search, Check, Monitor } from 'lucide-react';
import { TIMEZONE_REGIONS, TIMEZONES, getTimezoneById, getDeviceTimezone, type TimezoneOption } from '../utils/timezone';

interface TimezonePickerModalProps {
  isOpen: boolean;
  currentTimezone: string;
  onSelect: (timezone: string) => void;
  onClose: () => void;
}

export default function TimezonePickerModal({ isOpen, currentTimezone, onSelect, onClose }: TimezonePickerModalProps) {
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
      onSelect(selectedTimezone);
      setSelectedTimezone(null);
      setSearchQuery('');
    }
  };

  const handleClose = () => {
    setSelectedTimezone(null);
    setSearchQuery('');
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="timezone-modal-overlay" onClick={handleClose}>
      <div className="timezone-modal" onClick={(e) => e.stopPropagation()}>
        <div className="timezone-modal-header">
          <div className="timezone-modal-icon">
            <Globe size={32} />
          </div>
          <h2>Change Timezone</h2>
          <p>Select your timezone for accurate date tracking</p>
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
                  className={`timezone-option ${selectedTimezone === tz.id ? 'selected' : ''} ${tz.id === currentTimezone ? 'is-current' : ''} ${tz.id === deviceTimezone ? 'is-device' : ''}`}
                  onClick={() => setSelectedTimezone(tz.id)}
                >
                  <span className="timezone-option-label">{tz.label}</span>
                  {selectedTimezone === tz.id && (
                    <span className="timezone-option-check">
                      <Check size={16} />
                    </span>
                  )}
                  {tz.id === currentTimezone && (
                    <span className="timezone-current-badge">Current</span>
                  )}
                  {tz.id === deviceTimezone && tz.id !== currentTimezone && (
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
          <button className="btn btn-secondary" onClick={handleClose} style={{ marginRight: '12px' }}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={handleConfirm}
            disabled={!selectedTimezone}
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}
