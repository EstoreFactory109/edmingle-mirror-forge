import * as React from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Grid, ChevronDown, ChevronRight, BookOpen, Users, Layers, Calendar, FileText, Folder, MessageCircle, PlayCircle, File, Send, User, Megaphone, Info, Filter, MoreVertical, Frown } from 'lucide-react';

const Recordings: React.FC = () => {
  return (
    <div className="min-h-screen bg-gray-100">
      {/* Main Content */}
      <div className="p-6">
        <h1 className="text-2xl font-bold mb-6">Live Class Recordings</h1>
        {/* Add your recordings content here */}
      </div>
    </div>
  );
};

export default Recordings;
