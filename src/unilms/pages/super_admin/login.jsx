import React, { useState, useEffect } from 'react';
import AuthShell from '../../components/ui/AuthShell';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const SuperAdminLogin = () => {
    const navigate = useNavigate();
    const { login } = useAuth();
    const [isDarkMode, setIsDarkMode] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        const storedTheme = localStorage.getItem('theme') || localStorage.getItem('unilms_student_mode') || localStorage.getItem('org_theme_mode');
        if (storedTheme === 'dark' || document.body.classList.contains('dark-mode')) {
            setIsDarkMode(true);
            document.documentElement.classList.add('dark-mode');
            document.body.classList.add('dark-mode');
        } else {
            setIsDarkMode(false);
            document.documentElement.classList.remove('dark-mode');
            document.body.classList.remove('dark-mode');
        }
    }, []);

    const toggleTheme = () => {
        if (isDarkMode) {
            setIsDarkMode(false);
            document.documentElement.classList.remove('dark-mode');
            document.body.classList.remove('dark-mode');
            localStorage.setItem('theme', 'light');
            localStorage.setItem('unilms_student_mode', 'light');
            localStorage.setItem('org_theme_mode', 'light');
        } else {
            setIsDarkMode(true);
            document.documentElement.classList.add('dark-mode');
            document.body.classList.add('dark-mode');
            localStorage.setItem('theme', 'dark');
            localStorage.setItem('unilms_student_mode', 'dark');
            localStorage.setItem('org_theme_mode', 'dark');
        }
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        setError(null);
        setLoading(true);
        try {
            const res = await login({ identifier: email, password, role: 'super_admin' });
            if (res.success) {
                navigate('/unilms/superadmin/dashboard');
            } else {
                setError(res.error || 'Invalid Super Admin credentials.');
            }
        } catch (err) {
            setError(err.message || 'Login failed');
        } finally {
            setLoading(false);
        }
    };

    return (
    <AuthShell
      role="superadmin"
      tenantName={'UniLMS Platform'}
      title={'Platform control'}
      subtitle="Colleges, plans, payments and content creators."
      points={[
        { icon: 'fa-building-columns', text: 'Manage colleges and plans' },
        { icon: 'fa-credit-card', text: 'Track payments and renewals' },
        { icon: 'fa-pen-ruler', text: 'Oversee content creators' },
      ]}
      isDarkMode={isDarkMode}
      onToggleTheme={toggleTheme}
      error={error}
      photo="staff.jpg"
      hideRoleLinks
    >
          <div style={{ marginBottom: '18px', textAlign: 'left' }}>
            <div className="auth-eyebrow"><i className="fa-solid fa-layer-group" aria-hidden="true"></i> Super Admin</div>
            <h2 style={{ fontSize: '26px', fontWeight: 700, margin: '0 0 4px', letterSpacing: '-0.02em', color: isDarkMode ? '#F1F5F9' : '#0F172A' }}>Sign in</h2>
            <div style={{ fontSize: '13px', color: isDarkMode ? '#94A3B8' : '#6B7280' }}>Sign in with your platform email.</div>
          </div>


                {error && (
                    <div style={{
                        background: 'rgba(239, 68, 68, 0.12)',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        borderRadius: '10px',
                        padding: '10px 14px',
                        marginBottom: '16px',
                        fontSize: '13px',
                        color: 'var(--c-danger-fg)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                    }}>
                        <i className="fa-solid fa-circle-exclamation"></i>
                        <span>{error}</span>
                    </div>
                )}

                <form onSubmit={handleLogin} style={{ textAlign: 'left' }}>
                    {/* Email Field */}
                    <div style={{ marginBottom: '18px' }}>
                        <label style={{ 
                            display: 'block', 
                            marginBottom: '7px', 
                            fontSize: '12px', 
                            fontWeight: '700', 
                            textTransform: 'uppercase', 
                            letterSpacing: '0.5px',
                            color: isDarkMode ? '#CBD5E1' : '#475569' 
                        }}>
                            Email Address
                        </label>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                            <i className="fa-solid fa-envelope" style={{
                                position: 'absolute',
                                left: '14px',
                                color: isDarkMode ? '#64748B' : '#94A3B8',
                                fontSize: '13px'
                            }}></i>
                            <input 
                                type="email" 
                                name="email" 
                                className="form-control" 
                                value={email}
                                onChange={e => setEmail(e.target.value)}
                                required 
                                placeholder="admin@superadmin.com"
                                style={{
                                    width: '100%',
                                    padding: '12px 14px 12px 40px',
                                    border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.16)' : '1px solid #cbd5e1',
                                    borderRadius: '10px',
                                    background: isDarkMode ? '#1B212E' : '#ffffff',
                                    color: isDarkMode ? '#F8FAFC' : '#1e293b',
                                    fontSize: '14px',
                                    fontWeight: '500',
                                    boxSizing: 'border-box',
                                    outline: 'none',
                                    transition: 'all 0.2s ease'
                                }}
                            />
                        </div>
                    </div>

                    {/* Password Field */}
                    <div style={{ marginBottom: '24px' }}>
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: '7px'
                        }}>
                            <label style={{ 
                                fontSize: '12px', 
                                fontWeight: '700', 
                                textTransform: 'uppercase', 
                                letterSpacing: '0.5px',
                                color: isDarkMode ? '#CBD5E1' : '#475569' 
                            }}>
                                Password
                            </label>
                            <Link to="/unilms/forgot-password?type=superadmin" style={{ fontSize: '12px', color: isDarkMode ? '#A5B4FC' : 'var(--c-brand)', textDecoration: 'none', fontWeight: '600' }}>
                                Forgot?
                            </Link>
                        </div>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                            <i className="fa-solid fa-lock" style={{
                                position: 'absolute',
                                left: '14px',
                                color: isDarkMode ? '#64748B' : '#94A3B8',
                                fontSize: '13px'
                            }}></i>
                            <input 
                                type={showPassword ? "text" : "password"} 
                                name="password" 
                                className="form-control" 
                                value={password}
                                onChange={e => setPassword(e.target.value)}
                                required 
                                placeholder="Enter master password"
                                style={{
                                    width: '100%',
                                    padding: '12px 40px 12px 40px',
                                    border: isDarkMode ? '1px solid rgba(255, 255, 255, 0.16)' : '1px solid #cbd5e1',
                                    borderRadius: '10px',
                                    background: isDarkMode ? '#1B212E' : '#ffffff',
                                    color: isDarkMode ? '#F8FAFC' : '#1e293b',
                                    fontSize: '14px',
                                    fontWeight: '500',
                                    boxSizing: 'border-box',
                                    outline: 'none',
                                    transition: 'all 0.2s ease'
                                }}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                style={{
                                    position: 'absolute',
                                    right: '12px',
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    color: isDarkMode ? '#94A3B8' : '#64748B',
                                    fontSize: '14px',
                                    padding: '4px'
                                }}
                                title={showPassword ? "Hide password" : "Show password"}
                            >
                                <i className={showPassword ? "fa-solid fa-eye-slash" : "fa-solid fa-eye"}></i>
                            </button>
                        </div>
                    </div>

                    {/* Submit Button */}
                    <button 
                        type="submit" 
                        style={{
                            width: '100%',
                            background: isDarkMode ? '#2563EB' : '#1E3A8A',
                            color: '#ffffff',
                            border: 'none',
                            padding: '13px',
                            borderRadius: '10px',
                            fontSize: '15px',
                            fontWeight: '700',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '8px',
                            boxShadow: isDarkMode ? '0 4px 14px rgba(37, 99, 235, 0.4)' : '0 4px 14px rgba(30, 58, 138, 0.25)',
                            transition: 'all 0.2s ease'
                        }}
                    >
                        <span>Sign In</span>
                    </button>
                </form>
    </AuthShell>
    );
};

export default SuperAdminLogin;