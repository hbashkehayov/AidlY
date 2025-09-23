-- Create holidays table for Bulgarian public holidays
CREATE TABLE IF NOT EXISTS holidays (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    date DATE NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    is_recurring BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(date, name)
);

-- Add index for faster date lookups
CREATE INDEX idx_holidays_date ON holidays(date);
CREATE INDEX idx_holidays_year ON holidays(EXTRACT(YEAR FROM date));

-- Enable RLS
ALTER TABLE holidays ENABLE ROW LEVEL SECURITY;

-- Allow all authenticated users to read holidays
CREATE POLICY "Anyone can view holidays"
    ON holidays
    FOR SELECT
    TO authenticated
    USING (true);

-- Only admins can manage holidays
CREATE POLICY "Only admins can insert holidays"
    ON holidays
    FOR INSERT
    TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid()
            AND role = 'admin'
        )
    );

CREATE POLICY "Only admins can update holidays"
    ON holidays
    FOR UPDATE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid()
            AND role = 'admin'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid()
            AND role = 'admin'
        )
    );

CREATE POLICY "Only admins can delete holidays"
    ON holidays
    FOR DELETE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid()
            AND role = 'admin'
        )
    );

-- Insert Bulgarian public holidays for 2024 and 2025
INSERT INTO holidays (date, name, description, is_recurring) VALUES
    -- 2024
    ('2024-01-01', 'Нова година', 'New Year''s Day', true),
    ('2024-03-03', 'Национален празник', 'Liberation Day', true),
    ('2024-05-01', 'Ден на труда', 'Labour Day', true),
    ('2024-05-03', 'Велики петък', 'Good Friday (Orthodox)', false),
    ('2024-05-04', 'Велика събота', 'Holy Saturday (Orthodox)', false),
    ('2024-05-05', 'Великден', 'Easter Sunday (Orthodox)', false),
    ('2024-05-06', 'Втори ден на Великден', 'Easter Monday (Orthodox)', false),
    ('2024-05-06', 'Гергьовден', 'St. George''s Day', true),
    ('2024-05-24', 'Ден на българската просвета и култура', 'Day of Bulgarian Education and Culture', true),
    ('2024-09-06', 'Ден на Съединението', 'Unification Day', true),
    ('2024-09-22', 'Ден на независимостта', 'Independence Day', true),
    ('2024-12-24', 'Бъдни вечер', 'Christmas Eve', true),
    ('2024-12-25', 'Коледа', 'Christmas Day', true),
    ('2024-12-26', 'Втори ден на Коледа', 'Boxing Day', true),
    
    -- 2025
    ('2025-01-01', 'Нова година', 'New Year''s Day', true),
    ('2025-03-03', 'Национален празник', 'Liberation Day', true),
    ('2025-04-18', 'Велики петък', 'Good Friday (Orthodox)', false),
    ('2025-04-19', 'Велика събота', 'Holy Saturday (Orthodox)', false),
    ('2025-04-20', 'Великден', 'Easter Sunday (Orthodox)', false),
    ('2025-04-21', 'Втори ден на Великден', 'Easter Monday (Orthodox)', false),
    ('2025-05-01', 'Ден на труда', 'Labour Day', true),
    ('2025-05-06', 'Гергьовден', 'St. George''s Day', true),
    ('2025-05-24', 'Ден на българската просвета и култура', 'Day of Bulgarian Education and Culture', true),
    ('2025-09-06', 'Ден на Съединението', 'Unification Day', true),
    ('2025-09-22', 'Ден на независимостта', 'Independence Day', true),
    ('2025-12-24', 'Бъдни вечер', 'Christmas Eve', true),
    ('2025-12-25', 'Коледа', 'Christmas Day', true),
    ('2025-12-26', 'Втори ден на Коледа', 'Boxing Day', true)
ON CONFLICT (date, name) DO NOTHING;

-- Create function to check if a date is a holiday
CREATE OR REPLACE FUNCTION is_holiday(check_date DATE)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM holidays
        WHERE date = check_date
    );
END;
$$ LANGUAGE plpgsql STABLE;

-- Create function to calculate working days between two dates
CREATE OR REPLACE FUNCTION calculate_working_days(
    start_date DATE,
    end_date DATE
) RETURNS INTEGER AS $$
DECLARE
    working_days INTEGER := 0;
    check_date DATE := start_date;
BEGIN
    WHILE check_date <= end_date LOOP
        -- Check if it's not weekend and not a holiday
        IF EXTRACT(DOW FROM check_date) NOT IN (0, 6) 
           AND NOT is_holiday(check_date) THEN
            working_days := working_days + 1;
        END IF;
        check_date := check_date + INTERVAL '1 day';
    END LOOP;
    
    RETURN working_days;
END;
$$ LANGUAGE plpgsql STABLE;

-- Create function to get next working day
CREATE OR REPLACE FUNCTION get_next_working_day(from_date DATE)
RETURNS DATE AS $$
DECLARE
    next_date DATE := from_date + INTERVAL '1 day';
BEGIN
    WHILE EXTRACT(DOW FROM next_date) IN (0, 6) OR is_holiday(next_date) LOOP
        next_date := next_date + INTERVAL '1 day';
    END LOOP;
    
    RETURN next_date;
END;
$$ LANGUAGE plpgsql STABLE;

-- Update leave_requests table to add working_days column
ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS working_days INTEGER;

-- Create trigger to automatically calculate working days for leave requests
CREATE OR REPLACE FUNCTION update_leave_working_days()
RETURNS TRIGGER AS $$
BEGIN
    NEW.working_days := calculate_working_days(NEW.start_date, NEW.end_date);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER calculate_leave_working_days
    BEFORE INSERT OR UPDATE OF start_date, end_date
    ON leave_requests
    FOR EACH ROW
    EXECUTE FUNCTION update_leave_working_days();

-- Update existing leave requests with working days
UPDATE leave_requests 
SET working_days = calculate_working_days(start_date, end_date)
WHERE working_days IS NULL;