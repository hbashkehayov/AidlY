-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create enum types
CREATE TYPE user_role AS ENUM ('admin', 'employee', 'team_leader', 'accountant');
CREATE TYPE leave_type AS ENUM ('paid', 'unpaid', 'sick');
CREATE TYPE request_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE attendance_status AS ENUM ('present', 'absent', 'late', 'leave');

-- Create teams table
CREATE TABLE teams (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    team_leader_id UUID,
    max_on_leave INTEGER DEFAULT 2,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create profiles table
CREATE TABLE profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT,
    role user_role DEFAULT 'employee',
    team_id UUID REFERENCES teams(id),
    annual_leave_days INTEGER DEFAULT 20,
    used_leave_days INTEGER DEFAULT 0,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add foreign key for team leader after profiles table is created
ALTER TABLE teams ADD CONSTRAINT fk_team_leader 
    FOREIGN KEY (team_leader_id) REFERENCES profiles(id);

-- Create leave_requests table
CREATE TABLE leave_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    type leave_type NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status request_status DEFAULT 'pending',
    approver_id UUID REFERENCES profiles(id),
    approved_at TIMESTAMPTZ,
    note TEXT,
    rejection_reason TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create sick_notes table
CREATE TABLE sick_notes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    file_url TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create attendance table
CREATE TABLE attendance (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    check_in TIMESTAMPTZ,
    check_out TIMESTAMPTZ,
    status attendance_status NOT NULL DEFAULT 'absent',
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, date)
);

-- Create email_logs table
CREATE TABLE email_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    to TEXT NOT NULL,
    subject TEXT NOT NULL,
    template TEXT,
    status TEXT NOT NULL,
    resend_id TEXT,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create schedules table
CREATE TABLE schedules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    day_of_week INTEGER NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, day_of_week)
);

-- Create indexes
CREATE INDEX idx_attendance_user_id ON attendance(user_id);
CREATE INDEX idx_attendance_date ON attendance(date);
CREATE INDEX idx_attendance_status ON attendance(status);
CREATE INDEX idx_leave_requests_user_id ON leave_requests(user_id);
CREATE INDEX idx_leave_requests_status ON leave_requests(status);
CREATE INDEX idx_leave_requests_dates ON leave_requests(start_date, end_date);
CREATE INDEX idx_sick_notes_user_id ON sick_notes(user_id);
CREATE INDEX idx_sick_notes_dates ON sick_notes(start_date, end_date);
CREATE INDEX idx_email_logs_to ON email_logs(to);
CREATE INDEX idx_profiles_role ON profiles(role);
CREATE INDEX idx_profiles_team ON profiles(team_id);
CREATE INDEX idx_teams_leader ON teams(team_leader_id);

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language plpgsql;

-- Create triggers for updated_at
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_attendance_updated_at BEFORE UPDATE ON attendance
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_leave_requests_updated_at BEFORE UPDATE ON leave_requests
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_teams_updated_at BEFORE UPDATE ON teams
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_schedules_updated_at BEFORE UPDATE ON schedules
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_sick_notes_updated_at BEFORE UPDATE ON sick_notes
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Create function to handle new user signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO profiles (id, email, full_name, role, annual_leave_days, used_leave_days)
    VALUES (
        NEW.id, 
        NEW.email, 
        COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
        'employee',
        20,
        0
    );
    RETURN NEW;
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'Error creating profile for user %: %', NEW.id, SQLERRM;
        RETURN NEW;
END;
$$ language plpgsql SECURITY DEFINER;

-- Trigger for new user signup
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Create function to check team leave limits
CREATE OR REPLACE FUNCTION check_team_leave_limit(
    p_team_id UUID,
    p_start_date DATE,
    p_end_date DATE,
    p_exclude_user_id UUID DEFAULT NULL
)
RETURNS INTEGER AS $$
DECLARE
    v_count INTEGER;
    v_max_allowed INTEGER;
BEGIN
    -- Get the max allowed on leave for the team
    SELECT max_on_leave INTO v_max_allowed
    FROM teams
    WHERE id = p_team_id;
    
    -- Count current approved leaves overlapping with the period
    SELECT COUNT(DISTINCT lr.user_id) INTO v_count
    FROM leave_requests lr
    JOIN profiles p ON lr.user_id = p.id
    WHERE p.team_id = p_team_id
    AND lr.status = 'approved'
    AND lr.start_date <= p_end_date
    AND lr.end_date >= p_start_date
    AND (p_exclude_user_id IS NULL OR lr.user_id != p_exclude_user_id);
    
    RETURN v_count;
END;
$$ language plpgsql;

-- Row Level Security (RLS)
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE sick_notes ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view their own profile"
    ON profiles FOR SELECT
    USING (auth.uid() = id);

CREATE POLICY "Team leaders can view team members"
    ON profiles FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles p1
            WHERE p1.id = auth.uid() 
            AND p1.role = 'team_leader'
            AND p1.team_id = profiles.team_id
        )
    );

CREATE POLICY "Admins and accountants can view all profiles"
    ON profiles FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() AND role IN ('admin', 'accountant')
        )
    );

CREATE POLICY "Users can update their own profile"
    ON profiles FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id AND role = (SELECT role FROM profiles WHERE id = auth.uid()));

CREATE POLICY "Admins can update all profiles"
    ON profiles FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    );

-- Teams policies
CREATE POLICY "All authenticated users can view teams"
    ON teams FOR SELECT
    USING (auth.uid() IS NOT NULL);

CREATE POLICY "Only admins can manage teams"
    ON teams FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    );

-- Leave requests policies
CREATE POLICY "Users can view their own leave requests"
    ON leave_requests FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Team leaders can view team leave requests"
    ON leave_requests FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles p1
            JOIN profiles p2 ON p1.team_id = p2.team_id
            WHERE p1.id = auth.uid() 
            AND p1.role = 'team_leader'
            AND p2.id = leave_requests.user_id
        )
    );

CREATE POLICY "Admins and accountants can view all leave requests"
    ON leave_requests FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() AND role IN ('admin', 'accountant')
        )
    );

CREATE POLICY "Users can create their own leave requests"
    ON leave_requests FOR INSERT
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update their pending leave requests"
    ON leave_requests FOR UPDATE
    USING (user_id = auth.uid() AND status = 'pending')
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Team leaders can approve/reject team leave requests"
    ON leave_requests FOR UPDATE
    USING (
        EXISTS (
            SELECT 1 FROM profiles p1
            JOIN profiles p2 ON p1.team_id = p2.team_id
            WHERE p1.id = auth.uid() 
            AND p1.role = 'team_leader'
            AND p2.id = leave_requests.user_id
        )
    );

CREATE POLICY "Admins can manage all leave requests"
    ON leave_requests FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    );

-- Sick notes policies
CREATE POLICY "Users can view their own sick notes"
    ON sick_notes FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Users can upload their own sick notes"
    ON sick_notes FOR INSERT
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Team leaders can view team sick notes"
    ON sick_notes FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles p1
            JOIN profiles p2 ON p1.team_id = p2.team_id
            WHERE p1.id = auth.uid() 
            AND p1.role = 'team_leader'
            AND p2.id = sick_notes.user_id
        )
    );

CREATE POLICY "Admins and accountants can view all sick notes"
    ON sick_notes FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() AND role IN ('admin', 'accountant')
        )
    );

-- Attendance policies
CREATE POLICY "Users can view their own attendance"
    ON attendance FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Team leaders can view team attendance"
    ON attendance FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles p1
            JOIN profiles p2 ON p1.team_id = p2.team_id
            WHERE p1.id = auth.uid() 
            AND p1.role = 'team_leader'
            AND p2.id = attendance.user_id
        )
    );

CREATE POLICY "Admins can view all attendance"
    ON attendance FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    );

CREATE POLICY "Users can insert their own attendance"
    ON attendance FOR INSERT
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update their own attendance"
    ON attendance FOR UPDATE
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- Schedules policies
CREATE POLICY "Users can view their own schedules"
    ON schedules FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Team leaders can view team schedules"
    ON schedules FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM profiles p1
            JOIN profiles p2 ON p1.team_id = p2.team_id
            WHERE p1.id = auth.uid() 
            AND p1.role = 'team_leader'
            AND p2.id = schedules.user_id
        )
    );

CREATE POLICY "Admins can manage all schedules"
    ON schedules FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE id = auth.uid() AND role = 'admin'
        )
    );

CREATE POLICY "Team leaders can manage team schedules"
    ON schedules FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM profiles p1
            JOIN profiles p2 ON p1.team_id = p2.team_id
            WHERE p1.id = auth.uid() 
            AND p1.role = 'team_leader'
            AND p2.id = schedules.user_id
        )
    );

-- Allow system to create profiles during user signup (for the trigger)
CREATE POLICY "Allow system to create profiles during signup"
    ON profiles FOR INSERT
    WITH CHECK (true);