
import React, { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';

export type NavItemType = {
  name: string;
  path: string;
  icon: JSX.Element;
  hasDropdown?: boolean;
  children?: NavItemType[];
  isNew?: boolean;
};

type NavItemProps = {
  item: NavItemType;
  isGroupOpen: (groupName: string) => boolean;
  toggleGroup: (groupName: string) => void;
  location: { pathname: string };
};

const NavItem = ({ item, isGroupOpen, toggleGroup, location }: NavItemProps) => {
  const isActive = (path: string) => {
    if (path === '#') return false;
    return location.pathname === path || location.pathname.startsWith(path + '/');
  };

  if (item.hasDropdown && item.children) {
    // Check if any child is active
    const hasActiveChild = item.children.some(child => isActive(child.path));

    return (
      <div className="mb-1">
        <button 
          onClick={() => toggleGroup(item.name)}
          className={`flex items-center justify-between w-full px-3 py-2 text-sm rounded-md ${
            hasActiveChild ? 'bg-gray-700 text-white' : 'text-gray-300 hover:bg-gray-700 hover:text-white'
          }`}
        >
          <div className="flex items-center">
            <span className="mr-3">{item.icon}</span>
            <span>{item.name}</span>
          </div>
          {isGroupOpen(item.name) ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
        </button>
        
        {isGroupOpen(item.name) && item.children && (
          <div className="ml-6 mt-1 space-y-1">
            {item.children.map(child => (
              <Link
                key={child.name}
                to={child.path}
                className={`flex items-center pl-3 pr-2 py-2 text-sm rounded-md ${
                  isActive(child.path)
                    ? 'bg-gray-700 text-white'
                    : 'text-gray-300 hover:bg-gray-600 hover:text-white'
                }`}
              >
                <span className="mr-2">{child.icon}</span>
                <span>{child.name}</span>
                {child.isNew && (
                  <span className="ml-2 bg-blue-100 text-blue-600 text-xs px-2 py-0.5 rounded-full font-bold">NEW</span>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <Link
      key={item.name}
      to={item.path}
      className={`flex items-center justify-between px-3 py-2 text-sm rounded-md ${
        isActive(item.path)
          ? 'bg-gray-700 text-white'
          : 'text-gray-300 hover:bg-gray-700 hover:text-white'
      }`}
    >
      <div className="flex items-center">
        <span className="mr-3">{item.icon}</span>
        <span>{item.name}</span>
      </div>
      {item.hasDropdown && (
        <ChevronRight className="h-4 w-4" />
      )}
    </Link>
  );
};

export default NavItem;
