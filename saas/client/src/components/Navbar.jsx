import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../App';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <nav className="navbar">
      <Link to="/dashboard" className="navbar-brand">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        AI SEO Optimizer
      </Link>

      <ul className="navbar-links">
        <li>
          <NavLink to="/dashboard" className={({ isActive }) => isActive ? 'active' : ''}>
            Dashboard
          </NavLink>
        </li>
        <li>
          <NavLink to="/sites/add" className={({ isActive }) => isActive ? 'active' : ''}>
            Add Site
          </NavLink>
        </li>
      </ul>

      <div className="navbar-right">
        {user && <span className="navbar-user">{user.name || user.email}</span>}
        <button className="btn-logout" onClick={handleLogout}>
          Log Out
        </button>
      </div>
    </nav>
  );
}
