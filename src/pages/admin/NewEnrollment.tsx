
import * as React from 'react';

const TABS = [
  { key: 'bulk', label: 'Bulk Enrollment' },
  { key: 'single', label: 'Single Enrollment' },
  { key: 'registration', label: 'Learner Registration' },
];

const NewEnrollment: React.FC = () => {
  const [activeTab, setActiveTab] = React.useState('bulk');
  const [registrationMode, setRegistrationMode] = React.useState<'upload' | 'manual'>('upload');
  const [learners, setLearners] = React.useState([
    { name: '', email: '', mobile: '', password: '', regNo: '' }
  ]);
  const [selectedBulkFile, setSelectedBulkFile] = React.useState<File | null>(null);
  const bulkFileInputRef = React.useRef<HTMLInputElement>(null);

  const addLearner = () => {
    setLearners([...learners, { name: '', email: '', mobile: '', password: '', regNo: '' }]);
  };

  const updateLearner = (idx: number, field: string, value: string) => {
    setLearners(learners.map((l, i) => i === idx ? { ...l, [field]: value } : l));
  };

  const removeLearner = (idx: number) => {
    setLearners(learners.filter((_, i) => i !== idx));
  };

  const handleBulkFileClick = () => {
    bulkFileInputRef.current?.click();
  };
  const handleBulkFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedBulkFile(e.target.files[0]);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      {/* Header */}
      <div className="mb-2">
        <h1 className="text-2xl font-bold text-gray-900">New Enrollment</h1>
        <p className="text-gray-500 mt-1 text-base">
          Add and enroll learners manually or Import in Bulk with CSVs.
        </p>
      </div>
      {/* Tabs */}
      <div className="flex space-x-8 border-b border-gray-200 mb-8">
        {TABS.map(tab => (
          <button
            key={tab.key}
            className={`pb-2 text-base font-medium transition-colors border-b-2 ${
              activeTab === tab.key
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-400 hover:text-blue-600'
            }`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {/* Bulk Enrollment Tab Content */}
      {activeTab === 'bulk' && (
        <div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Course <span className="text-red-500">*</span></label>
              <select className="w-full border border-gray-200 rounded-md px-3 py-2 bg-gray-50 text-gray-700 focus:outline-none" disabled>
                <option>Select course</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Batch</label>
              <select className="w-full border border-gray-200 rounded-md px-3 py-2 bg-gray-50 text-gray-700 focus:outline-none" disabled>
                <option>Select batch</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Place of Supply</label>
              <select className="w-full border border-gray-200 rounded-md px-3 py-2 bg-gray-50 text-gray-700 focus:outline-none" disabled>
                <option>Select place of supply</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Currency <span className="text-red-500">*</span></label>
              <select className="w-full border border-gray-200 rounded-md px-3 py-2 bg-gray-50 text-gray-700 focus:outline-none" disabled>
                <option>Select currency</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Fees scheme <span className="text-red-500">*</span></label>
              <select className="w-full border border-gray-200 rounded-md px-3 py-2 bg-gray-50 text-gray-700 focus:outline-none" disabled>
                <option>Select template</option>
              </select>
            </div>
          </div>
          {/* File Upload */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-gray-700">Upload file</label>
              <a href="#" className="text-blue-600 text-sm font-medium hover:underline">Download Sample File</a>
            </div>
            <input
              type="file"
              accept=".csv"
              ref={bulkFileInputRef}
              className="hidden"
              onChange={handleBulkFileChange}
            />
            <div
              className="border-2 border-dashed border-gray-200 rounded-lg flex flex-col items-center justify-center py-10 bg-gray-50 text-gray-400 text-center cursor-pointer hover:border-blue-400 transition"
              style={{ minHeight: 120 }}
              onClick={handleBulkFileClick}
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4a1 1 0 011-1h8a1 1 0 011 1v12m-4 4h-4a1 1 0 01-1-1v-4h6v4a1 1 0 01-1 1z" /></svg>
              <div className="font-medium">{selectedBulkFile ? selectedBulkFile.name : 'Upload a CSV file (.csv)'}</div>
              <div className="text-xs mt-1">Max. file size supported is 2MB</div>
            </div>
          </div>
          <button className="bg-blue-600 text-white px-6 py-2 rounded-md font-medium shadow hover:bg-blue-700 transition mb-8">Add learners</button>
          {/* Guidelines */}
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 text-sm text-gray-700">
            <div className="font-semibold mb-2">Guidelines to upload CSV files</div>
            <ul className="list-disc pl-5 space-y-1">
              <li><b>For Passwords</b><br />Minimum 4 characters required. Passwords can also be left blank. If so, an 8-character alphanumeric password will be auto-generated. (Users will be prompted to reset password after their first login)</li>
              <li><b>For Date Fields</b><br />Date should be in a format of dd-mm-yyyy</li>
              <li><b>For Dropdowns</b><br />Dropdowns are case sensitive. John Smith ≠ john smith</li>
              <li><b>For Custom Fields</b><br />Custom fields are the columns which are having #custom_ as a prefix to the custom field column name.<br />For eg. #custom_native language</li>
            </ul>
          </div>
        </div>
      )}
      {/* Single Enrollment Tab Content */}
      {activeTab === 'single' && (
        <div>
          <div className="mb-6">
            <div className="font-semibold text-lg text-gray-900 mb-4">Enter details</div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Select email or mobile number <span className="text-red-500">*</span></label>
                <select className="w-full border border-gray-200 rounded-md px-3 py-2 bg-gray-50 text-gray-700 focus:outline-none">
                  <option>Mobile</option>
                  <option>Email</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Enter mobile number <span className="text-red-500">*</span></label>
                <div className="flex">
                  <span className="inline-flex items-center px-3 rounded-l-md border border-r-0 border-gray-200 bg-gray-50 text-gray-500 text-sm">+91</span>
                  <input type="text" className="flex-1 min-w-0 block w-full px-3 py-2 rounded-r-md border border-gray-200 bg-gray-50 text-gray-700 focus:outline-none" placeholder="Enter mobile number" />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NewEnrollment;
