import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { TableSkeletonLoader, TablePagination, ListFilters, downloadTableExport, useConfirmDialog, IndianDateInput } from '../../../../components';
import usePagedList from '../../../../hooks/usePagedList';
import staffService from '../../../../services/staff.service';
import academicsService from '../../../../services/academics.service';
import payrollService from '../../../../services/payroll.service';
import { formatDate } from '../../../../utils/date';
import { getActiveTenantIdentifier } from '../../../../services/api';
import { appUrl } from '../../../../utils/appUrl';

const SAMPLE_BULK_STAFF = [
  {
    'Staff Code': 'FO-001',
    'First Name': 'Sunita',
    'Last Name': 'Rawat',
    'Official Email': 'frontdesk@lms.com',
    'Phone Number': '9876543201',
    'Department': 'Central Administration / General Operations',
    'Staff Type': 'Non-Teaching',
    'Designation': 'Front Desk Executive',
    'Base Salary': 28000,
    'Joining Date': formatDate(new Date())
  },
  {
    'Staff Code': 'ADM-001',
    'First Name': 'Manoj',
    'Last Name': 'Verma',
    'Official Email': 'admissions@lms.com',
    'Phone Number': '9876543202',
    'Department': 'Central Administration / General Operations',
    'Staff Type': 'Non-Teaching',
    'Designation': 'Admissions Counselor',
    'Base Salary': 40000,
    'Joining Date': formatDate(new Date())
  },
  {
    'Staff Code': 'ACC-001',
    'First Name': 'Rakesh',
    'Last Name': 'Gupta',
    'Official Email': 'accounts@lms.com',
    'Phone Number': '9876543203',
    'Department': 'Central Administration / General Operations',
    'Staff Type': 'Non-Teaching',
    'Designation': 'Accounts Officer / Fee Cashier',
    'Base Salary': 45000,
    'Joining Date': formatDate(new Date())
  },
  {
    'Staff Code': 'EXAM-001',
    'First Name': 'Neha',
    'Last Name': 'Kulkarni',
    'Official Email': 'exams@lms.com',
    'Phone Number': '9876543204',
    'Department': 'Central Administration / General Operations',
    'Staff Type': 'Non-Teaching',
    'Designation': 'Examinations Assistant',
    'Base Salary': 38000,
    'Joining Date': formatDate(new Date())
  },
  {
    'Staff Code': 'LIB-001',
    'First Name': 'Suresh',
    'Last Name': 'Joshi',
    'Official Email': 'library@lms.com',
    'Phone Number': '9876543205',
    'Department': 'Central Administration / General Operations',
    'Staff Type': 'Non-Teaching',
    'Designation': 'Librarian Assistant',
    'Base Salary': 32000,
    'Joining Date': formatDate(new Date())
  },
  {
    'Staff Code': 'HST-001',
    'First Name': 'Ramesh',
    'Last Name': 'Yadav',
    'Official Email': 'hostel@lms.com',
    'Phone Number': '9876543206',
    'Department': 'Central Administration / General Operations',
    'Staff Type': 'Non-Teaching',
    'Designation': 'Hostel Warden',
    'Base Salary': 35000,
    'Joining Date': formatDate(new Date())
  },
  {
    'Staff Code': 'TRN-001',
    'First Name': 'Baldev',
    'Last Name': 'Singh',
    'Official Email': 'transport@lms.com',
    'Phone Number': '9876543207',
    'Department': 'Central Administration / General Operations',
    'Staff Type': 'Non-Teaching',
    'Designation': 'Transport Supervisor',
    'Base Salary': 32000,
    'Joining Date': formatDate(new Date())
  },
  {
    'Staff Code': 'TPO-001',
    'First Name': 'Ananya',
    'Last Name': 'Sen',
    'Official Email': 'tpo@lms.com',
    'Phone Number': '9876543208',
    'Department': 'Central Administration / General Operations',
    'Staff Type': 'Non-Teaching',
    'Designation': 'Placement Officer (TPO)',
    'Base Salary': 55000,
    'Joining Date': formatDate(new Date())
  },
  {
    'Staff Code': 'FAC-101',
    'First Name': 'Dr. Rajesh',
    'Last Name': 'Sharma',
    'Official Email': 'rajesh.faculty@lms.com',
    'Phone Number': '9876543209',
    'Department': 'Computer Science & Engineering',
    'Staff Type': 'Teaching',
    'Designation': 'Assistant Professor',
    'Base Salary': 65000,
    'Joining Date': formatDate(new Date())
  },
  {
    'Staff Code': 'FAC-102',
    'First Name': 'Prof. Sneha',
    'Last Name': 'Iyer',
    'Official Email': 'sneha.faculty@lms.com',
    'Phone Number': '9876543210',
    'Department': 'Computer Science & Engineering',
    'Staff Type': 'Teaching',
    'Designation': 'Associate Professor',
    'Base Salary': 75000,
    'Joining Date': formatDate(new Date())
  },
  {
    'Staff Code': 'HOD-001',
    'First Name': 'Dr. Vikram',
    'Last Name': 'Malhotra',
    'Official Email': 'hod.cse@lms.com',
    'Phone Number': '9876543211',
    'Department': 'Computer Science & Engineering',
    'Staff Type': 'Teaching',
    'Designation': 'Professor & HOD',
    'Base Salary': 110000,
    'Joining Date': formatDate(new Date())
  }
];

const OrgHrEmployeesIndex = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();
  // N2-08: read-only viewers (e.g. Principal) see the list but not the add/edit/remove or payroll controls.
  const sessionUser = (() => {
    try { return JSON.parse(localStorage.getItem('unilms_user') || '{}'); } catch { return {}; }
  })();
  const sessionPerms = Array.isArray(sessionUser?.permissions) ? sessionUser.permissions : [];
  const isCollegeAdmin = ['campus_admin', 'super_admin'].includes(String(sessionUser?.role || '').toLowerCase()) || Boolean(sessionUser?.is_org_admin);
  const canManageStaff = isCollegeAdmin || sessionPerms.includes('hr_employees');
  const canRunPayroll = isCollegeAdmin || sessionPerms.includes('hr_payroll');
  const [departments, setDepartments] = useState([]);
  const [deptsLoading, setDeptsLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState(null);
  const [formError, setFormError] = useState(null);
  const [createdCreds, setCreatedCreds] = useState(null);
  const [editingStaffId, setEditingStaffId] = useState(null);

  const {
    items: rawEmployees,
    total: totalItems,
    page: currentPage,
    pageSize,
    counts,
    loading: listLoading,
    isTruncated,
    search,
    filters,
    setSearch,
    setFilter,
    setPage: setCurrentPage,
    setPageSize,
    resetFilters,
    reload: refreshEmployees,
  } = usePagedList(
    (params) => staffService.getStaff(params),
    {
      defaultPageSize: 10,
      defaultSortBy: 'employeeCode',
      defaultSortOrder: 'asc',
    }
  );

  const deptFilter = filters.departmentId || 'All';
  const statusFilter = filters.status || 'All';
  const loading = deptsLoading || listLoading;

  const employees = useMemo(() => {
    return (Array.isArray(rawEmployees) ? rawEmployees : []).map(s => {
      const isHod = departments.some((d) => d.headStaffId && d.headStaffId === s.id);
      return {
        id: s.id,
        employee_code: s.employeeCode || '—',
        first_name: s.firstName || '',
        last_name: s.lastName || '',
        full_name: `${s.firstName || ''} ${s.lastName || ''}`.trim() || 'Staff Member',
        email: s.email || '—',
        phone: s.phone || '',
        department_id: s.departmentId || s.department?.id || '',
        department_name: s.department?.name || 'Central Administration',
        designation_name: s.designation || 'Staff',
        raw_staff_type: s.staffType === 'Administrative' || s.staffType === 'Non-Teaching' ? 'Non-Teaching' : 'Teaching',
        employment_type: s.employmentType || '',
        joining_date: s.joiningDate ? s.joiningDate.split('T')[0] : '',
        base_salary: s.basicSalary !== undefined ? (Number(s.basicSalary) || 0) : null,
        status: s.status === 'active' ? 'Active' : 'Inactive',
        is_hod: isHod,
      };
    });
  }, [rawEmployees, departments]);

  const [exporting, setExporting] = useState(false);
  const [exportWarning, setExportWarning] = useState('');

  const [employmentTypes, setEmploymentTypes] = useState([]);
  const [designations, setDesignations] = useState([
    'Professor', 'Associate Professor', 'Assistant Professor', 'Lecturer',
    'Lab Assistant', 'Lab Superintendent', 'Training & Placement Officer',
    'Librarian', 'Administrative Staff', 'Accountant', 'Office Assistant',
    'Driver', 'Warden', 'Other',
  ]);
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    employee_code: '',
    department_id: '',
    designation_name: 'Assistant Professor',
    staff_type: 'Teaching',
    employment_type: '',
    joining_date: new Date().toISOString().split('T')[0],
    base_salary: 50000,
    is_hod: false,
  });

  const existingStaffCode = useMemo(() => {
    const code = formData.employee_code.trim().toUpperCase();
    if (!code) return null;
    return employees.find(e => e.id !== editingStaffId && (e.employee_code || '').toUpperCase() === code);
  }, [formData.employee_code, employees, editingStaffId]);

  const existingStaffEmail = useMemo(() => {
    const email = formData.email.trim().toLowerCase();
    if (!email) return null;
    return employees.find(e => e.id !== editingStaffId && (e.email || '').toLowerCase() === email);
  }, [formData.email, employees, editingStaffId]);

  // Bulk Excel Import State
  const fileInputRef = useRef(null);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkFileName, setBulkFileName] = useState('');
  const [parsedRows, setParsedRows] = useState([]);
  const [bulkImporting, setBulkImporting] = useState(false);
  const [bulkReport, setBulkReport] = useState(null);

  const handleDownloadSampleExcel = (format = 'xlsx') => {
    try {
      const ws = XLSX.utils.json_to_sheet(SAMPLE_BULK_STAFF);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Staff_Onboarding');
      if (format === 'csv') {
        XLSX.writeFile(wb, 'UniLMS_Staff_Bulk_Onboarding_Template.csv', { bookType: 'csv' });
      } else {
        XLSX.writeFile(wb, 'UniLMS_Staff_Bulk_Onboarding_Template.xlsx', { bookType: 'xlsx' });
      }
      showToast(`Sample onboarding template (${format.toUpperCase()}) downloaded!`);
    } catch (e) {
      console.error('Download sample error:', e);
      showToast('Failed to download template: ' + e.message, 'error');
    }
  };

  const handleExportRoster = async (format = 'xlsx') => {
    try {
      setExporting(true);
      setExportWarning('');
      const res = await downloadTableExport('/staff/export', {
        format: format === 'csv' ? 'csv' : 'xlsx',
        search: search || undefined,
        departmentId: deptFilter !== 'All' ? deptFilter : undefined,
        status: statusFilter !== 'All' ? statusFilter : undefined,
      }, `UniLMS_Active_Staff_Roster.${format === 'csv' ? 'csv' : 'xlsx'}`);
      if (res?.truncated) {
        setExportWarning(`Export capped at ${res.limit?.toLocaleString() || '50,000'} rows out of ${res.total?.toLocaleString() || 'all'}. Narrow filters to export fewer records.`);
      }
      showToast(`Active staff roster exported as ${String(format).toUpperCase()}!`);
    } catch (e) {
      console.error('Export error:', e);
      showToast('Failed to export roster: ' + e.message, 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkFileName(file.name);
    setBulkReport(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target.result;
        const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const json = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

        if (!json || json.length === 0) {
          showToast('Uploaded sheet is empty or contains no data rows.', 'error');
          return;
        }

        const seenCodes = new Set();
        const seenEmails = new Set();

        const validated = json.map((row, idx) => {
          const normalizedRow = {};
          Object.keys(row).forEach(k => {
            normalizedRow[k.trim().toLowerCase()] = row[k];
          });

          const code = (normalizedRow['staff code'] || normalizedRow['staffcode'] || normalizedRow['employee_code'] || normalizedRow['employee code'] || normalizedRow['code'] || '').toString().trim();
          const firstName = (normalizedRow['first name'] || normalizedRow['firstname'] || normalizedRow['first_name'] || normalizedRow['name'] || '').toString().trim();
          const lastName = (normalizedRow['last name'] || normalizedRow['lastname'] || normalizedRow['last_name'] || '').toString().trim();
          const email = (normalizedRow['official email'] || normalizedRow['email'] || normalizedRow['email address'] || '').toString().trim().toLowerCase();
          const phone = (normalizedRow['phone number'] || normalizedRow['phone'] || normalizedRow['mobile'] || '').toString().trim();
          const dept = (normalizedRow['department'] || normalizedRow['department_name'] || 'Central Administration / General Operations').toString().trim();
          const staffType = (normalizedRow['staff type'] || normalizedRow['staff_type'] || 'Non-Teaching').toString().trim();
          const des = (normalizedRow['designation'] || normalizedRow['designation / role'] || normalizedRow['role'] || 'Staff').toString().trim();
          const salary = parseFloat(normalizedRow['base salary'] || normalizedRow['base_salary'] || normalizedRow['salary'] || 45000);
          const rawJoiningDate = normalizedRow['joining date'] ?? normalizedRow['joining_date'];
          let joiningDate = '';
          let joiningDateError = '';
          if (rawJoiningDate instanceof Date && !Number.isNaN(rawJoiningDate.getTime())) {
            joiningDate = formatDate(rawJoiningDate);
          } else if (rawJoiningDate !== undefined && rawJoiningDate !== null && String(rawJoiningDate).trim() !== '') {
            const s = String(rawJoiningDate).trim();
            const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
            if (!m) {
              joiningDateError = `Row ${idx + 1}: Joining Date '${s}' must be in dd/mm/yyyy format.`;
            } else {
              const dd = Number(m[1]);
              const mm = Number(m[2]);
              const yyyy = Number(m[3]);
              const probe = new Date(Date.UTC(yyyy, mm - 1, dd));
              if (probe.getUTCFullYear() !== yyyy || probe.getUTCMonth() !== mm - 1 || probe.getUTCDate() !== dd) {
                joiningDateError = `Row ${idx + 1}: Joining Date '${s}' is not a valid calendar date.`;
              } else {
                joiningDate = s;
              }
            }
          } else {
            joiningDate = formatDate(new Date());
          }

          let isValid = true;
          let conflictReason = '';

          // Check Department matching
          let resolvedDept = dept;
          let deptWarning = '';
          const isGeneral = !dept || dept.toLowerCase() === 'central administration' || dept.toLowerCase().includes('general');
          if (!isGeneral) {
            const matchedDept = departments.find(d => 
              d.name.toLowerCase() === dept.toLowerCase() || 
              (d.code && d.code.toLowerCase() === dept.toLowerCase()) || 
              d.name.toLowerCase().includes(dept.toLowerCase())
            );
            if (matchedDept) {
              resolvedDept = matchedDept.name;
            } else {
              deptWarning = `"${dept}" not recognized → Assigned to Central Administration`;
              resolvedDept = 'Central Administration';
            }
          }

          if (!code || !firstName || !email) {
            isValid = false;
            conflictReason = 'Missing required field: Code, First Name, or Email.';
          } else if (joiningDateError) {
            isValid = false;
            conflictReason = joiningDateError;
          } else if (phone && !/^\d{10}$/.test(phone)) {
            isValid = false;
            conflictReason = `Invalid Phone '${phone}': must be exactly 10 digits (numbers only).`;
          } else {
            const codeUpper = code.toUpperCase();
            if (seenCodes.has(codeUpper)) {
              isValid = false;
              conflictReason = `Duplicate Staff Code '${code}' in this uploaded sheet.`;
            } else if (seenEmails.has(email)) {
              isValid = false;
              conflictReason = `Duplicate Email '${email}' in this uploaded sheet.`;
            } else {
              const dbCodeConflict = employees.find(emp => (emp.employee_code || '').toUpperCase() === codeUpper);
              const dbEmailConflict = employees.find(emp => (emp.email || '').toLowerCase() === email);

              if (dbCodeConflict) {
                isValid = false;
                conflictReason = `Code '${code}' already belongs to ${dbCodeConflict.full_name}.`;
              } else if (dbEmailConflict) {
                isValid = false;
                conflictReason = `Email '${email}' already registered to ${dbEmailConflict.full_name} (${dbEmailConflict.employee_code}).`;
              }
            }
          }

          if (isValid) {
            seenCodes.add(code.toUpperCase());
            seenEmails.add(email);
          }

          return {
            rowNumber: idx + 1,
            employee_code: code,
            first_name: firstName,
            last_name: lastName,
            email,
            phone,
            department: resolvedDept,
            rawDepartment: dept,
            deptWarning,
            staff_type: staffType,
            designation: des,
            base_salary: salary,
            joining_date: joiningDate,
            isValid,
            conflictReason
          };
        });

        setParsedRows(validated);
      } catch (err) {
        console.error('File parsing error:', err);
        showToast('Failed to parse file: ' + err.message, 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleBulkSubmit = async () => {
    const validRows = parsedRows.filter(r => r.isValid);
    if (validRows.length === 0) {
      showToast('No valid staff records found to import.', 'error');
      return;
    }

    try {
      setBulkImporting(true);
      const res = await staffService.bulkImportStaff(validRows);
      setBulkReport(res);
      await fetchData();
      showToast(`Successfully onboarded ${res.imported || validRows.length} staff members!`);
    } catch (err) {
      console.error('Bulk import error:', err);
      showToast('Import failed: ' + (err.response?.data?.message || err.message), 'error');
    } finally {
      setBulkImporting(false);
    }
  };

  const fetchData = async () => {
    try {
      setDeptsLoading(true);
      const deptsData = await academicsService.getDepartments();
      const depts = Array.isArray(deptsData) ? deptsData : [];
      setDepartments(depts);
      await refreshEmployees();
    } catch (err) {
      console.error('Fetch employees error:', err);
    } finally {
      setDeptsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    payrollService.getDesignations().then((list) => {
      if (Array.isArray(list) && list.length > 0) setDesignations(list);
    });
    payrollService.getHrPolicies().then((p) => setEmploymentTypes(Array.isArray(p?.employmentTypes) ? p.employmentTypes : []));
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        fetchData();
      }
    }, 30000); // 30s smart background polling
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showToast = (msg, type = 'success') => {
    setToastMsg({ text: msg, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleOnboard = async (e) => {
    e.preventDefault();
    if (!formData.first_name.trim() || !formData.employee_code.trim()) return;

    if (!/^\d{10}$/.test(formData.phone || '')) {
      setFormError('Phone Number must be exactly 10 digits (numbers only).');
      return;
    }
    if (formData.staff_type === 'Teaching' && !formData.department_id) {
      setFormError('Please select a Department for Teaching / Faculty staff.');
      return;
    }
    if (existingStaffCode) {
      setFormError(`Staff member with Employee Code '${formData.employee_code}' already exists.`);
      return;
    }
    if (existingStaffEmail) {
      setFormError(`Staff member with Official Email '${formData.email}' already exists (${existingStaffEmail.full_name} - ${existingStaffEmail.employee_code}).`);
      return;
    }
    setFormError(null);

    const isEdit = Boolean(editingStaffId);
    const ok = await confirm({
      title: isEdit ? 'Confirm Update Employee' : 'Confirm Onboard Employee',
      message: isEdit
        ? `Save changes for ${formData.first_name} ${formData.last_name || ''} (${formData.employee_code})?`
        : `Are you sure you want to onboard ${formData.first_name} ${formData.last_name || ''} (${formData.employee_code}) as ${formData.designation_name}? An institutional account and one-time login credentials will be created.`,
      confirmText: isEdit ? 'Update Employee' : 'Onboard Employee',
      cancelText: 'Cancel',
      type: 'primary',
    });
    if (!ok) return;

    try {
      const payload = {
        employeeCode: formData.employee_code.trim().toUpperCase(),
        firstName: formData.first_name.trim(),
        lastName: formData.last_name.trim() || 'Staff',
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        departmentId: formData.department_id || undefined,
        designation: formData.designation_name,
        basicSalary: parseFloat(formData.base_salary) || 50000,
        staffType: formData.staff_type === 'Teaching' ? 'Teaching' : 'Administrative',
        employmentType: formData.employment_type || null,
        joiningDate: formData.joining_date || undefined,
      };

      let savedStaff;
      if (isEdit) {
        savedStaff = await staffService.updateStaff(editingStaffId, payload);
      } else {
        savedStaff = await staffService.createStaff({ ...payload, createAuthAccount: true });
      }

      const savedId = savedStaff?.id || editingStaffId;
      if (formData.department_id && savedId) {
        const targetDept = departments.find((d) => d.id === formData.department_id);
        if (formData.is_hod) {
          await academicsService.updateDepartment(formData.department_id, { headStaffId: savedId }).catch(() => {});
        } else if (isEdit && targetDept?.headStaffId === savedId) {
          await academicsService.updateDepartment(formData.department_id, { headStaffId: null }).catch(() => {});
        }
      }

      setFormError(null);
      setEditingStaffId(null);
      if (!isEdit && savedStaff?.temporaryPassword) {
        const collegeCode = getActiveTenantIdentifier() || 'ORG';
        const loginUrl = appUrl('/unilms/org/login');
        setCreatedCreds({
          name: `${formData.first_name} ${formData.last_name || ''}`.trim(),
          employeeCode: formData.employee_code.trim(),
          email: formData.email.trim(),
          temporaryPassword: savedStaff.temporaryPassword,
          collegeCode,
          loginUrl,
        });
      }
      showToast(
        isEdit
          ? `Updated profile for "${formData.first_name}".`
          : savedStaff?.temporaryPassword
            ? `Staff member "${formData.first_name}" onboarded with a one-time portal password.`
            : `Staff profile for "${formData.first_name}" onboarded. IT can now provision portal credentials in System Settings → Users.`,
        'success',
      );
      fetchData();
      setFormData({
        first_name: '',
        last_name: '',
        email: '',
        phone: '',
        employee_code: '',
        department_id: departments[0]?.id || '',
        designation_name: 'Assistant Professor',
        staff_type: 'Teaching',
        employment_type: '',
        joining_date: new Date().toISOString().split('T')[0],
        base_salary: 50000,
        is_hod: false,
      });
    } catch (err) {
      console.error('Onboard/update staff error:', err);
      const msg = err.response?.data?.message || (isEdit ? 'Failed to update staff member.' : 'Failed to onboard staff member.');
      setFormError(msg);
      showToast(msg, 'error');
    }
  };

  const handleStartEdit = (emp) => {
    setFormError(null);
    setEditingStaffId(emp.id);
    setFormData({
      first_name: emp.first_name || '',
      last_name: emp.last_name || '',
      email: emp.email === '—' ? '' : (emp.email || ''),
      phone: emp.phone || '',
      employee_code: emp.employee_code === '—' ? '' : (emp.employee_code || ''),
      department_id: emp.department_id || '',
      designation_name: emp.designation_name || 'Assistant Professor',
      staff_type: emp.raw_staff_type || 'Teaching',
      employment_type: emp.employment_type || '',
      joining_date: emp.joining_date || new Date().toISOString().split('T')[0],
      base_salary: emp.base_salary || 50000,
      is_hod: Boolean(emp.is_hod),
    });
  };

  const handleCancelEdit = () => {
    setEditingStaffId(null);
    setFormError(null);
    setFormData({
      first_name: '',
      last_name: '',
      email: '',
      phone: '',
      employee_code: '',
      department_id: departments[0]?.id || '',
      designation_name: 'Assistant Professor',
      staff_type: 'Teaching',
      employment_type: '',
      joining_date: new Date().toISOString().split('T')[0],
      base_salary: 50000,
      is_hod: false,
    });
  };

  const handleRemove = async (id, name) => {
    const ok = await confirm({
      title: 'Confirm Delete Employee Profile',
      message: `Are you sure you want to permanently remove the profile for "${name}" from the database?`,
      confirmText: 'Remove Employee',
      cancelText: 'Cancel',
      type: 'danger',
    });
    if (!ok) return;

    try {
      await staffService.deleteStaff(id);
      showToast(`Employee "${name}" removed from database.`);
      fetchData();
    } catch (err) {
      console.error('Delete staff error:', err);
      showToast('Failed to delete staff member.');
    }
  };

  const paginatedEmployees = employees;

  return (
    <>
      <section className="view-section active">
        {toastMsg && (
          <div style={{
            background: toastMsg.type === 'error' ? '#EF4444' : '#10B981',
            color: '#fff',
            padding: '12px 18px',
            borderRadius: '10px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: toastMsg.type === 'error' ? '0 4px 12px rgba(239, 68, 68, 0.25)' : '0 4px 12px rgba(16, 185, 129, 0.25)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '600', fontSize: '13px' }}>
              <i className={`fa-solid ${toastMsg.type === 'error' ? 'fa-circle-xmark' : 'fa-circle-check'}`}></i>
              {toastMsg.text}
            </div>
            <button onClick={() => setToastMsg(null)} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '13.5px' }}>
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>
        )}

        {/* Top Header Card */}
        <div
          style={{
            background: 'var(--card-bg, #fff)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            padding: 'clamp(16px, 3vw, 22px) clamp(18px, 3vw, 26px)',
            marginBottom: '20px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '46px',
                height: '46px',
                minWidth: '46px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #10B981, #059669)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.3)'
              }}
            >
              <i className="fa-solid fa-id-card-clip"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Employees
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Teaching and non-teaching staff.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => {
                setIsBulkModalOpen(true);
                setParsedRows([]);
                setBulkFileName('');
                setBulkReport(null);
              }}
              className="btn btn-outline"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: '700',
                fontSize: '13px',
                padding: '10px 18px',
                borderRadius: '10px',
                border: '1.5px solid #10B981',
                background: 'rgba(16, 185, 129, 0.08)',
                color: 'var(--c-success-fg)',
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              <i className="fa-solid fa-file-excel"></i>
              <span>Bulk Excel Onboard</span>
            </button>
            <Link
              to="/unilms/org/staff/directory"
              className="btn btn-outline"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', textDecoration: 'none', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', color: 'var(--text-primary)', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-users" style={{ color: 'var(--c-success-fg)' }}></i>
              <span>Staff Directory</span>
            </Link>
{canRunPayroll && (
                        <Link
              to="/unilms/org/hr/payroll"
              className="btn btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: '700', fontSize: '13px', padding: '10px 18px', borderRadius: '10px', background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)', color: '#fff', textDecoration: 'none', boxShadow: '0 4px 14px rgba(16, 185, 129, 0.25)', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-file-invoice-dollar"></i>
              <span>Payroll Console</span>
            </Link>
            )}
          </div>
        </div>

        {/* 2-Column Responsive Layout */}
        <div style={{ display: 'grid', gridTemplateColumns: canManageStaff ? 'minmax(300px, 360px) 1fr' : '1fr', gap: '16px' }}>

          {/* Onboarding Form Card */}
          {canManageStaff && (
          <div className="card" style={{ padding: '22px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', height: 'fit-content' }}>
            <h2 style={{ marginTop: 0, fontSize: '14px', fontWeight: '700', marginBottom: '16px', color: 'var(--text-primary)' }}>
              Onboard New Staff Member
            </h2>
            <form onSubmit={handleOnboard}>
              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>First Name</label>
                <input
                  type="text"
                  required
                  value={formData.first_name}
                  onChange={(e) => setFormData(p => ({ ...p, first_name: e.target.value }))}
                  placeholder="e.g. Dr. Rajesh"
                  className="form-control"
                  style={{ width: '100%', height: '38px', borderRadius: '8px' }}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Last Name</label>
                <input
                  type="text"
                  value={formData.last_name}
                  onChange={(e) => setFormData(p => ({ ...p, last_name: e.target.value }))}
                  placeholder="e.g. Sharma"
                  className="form-control"
                  style={{ width: '100%', height: '38px', borderRadius: '8px' }}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Staff Code / Employee ID</label>
                <input
                  type="text"
                  required
                  value={formData.employee_code}
                  onChange={(e) => setFormData(p => ({ ...p, employee_code: e.target.value }))}
                  placeholder="e.g. FAC-2005"
                  className="form-control"
                  style={{
                    width: '100%',
                    height: '38px',
                    borderRadius: '8px',
                    border: existingStaffCode ? '1.5px solid #EF4444' : undefined,
                    background: existingStaffCode ? '#FEF2F2' : undefined
                  }}
                />
                {existingStaffCode && (
                  <div style={{ color: 'var(--c-danger-fg)', fontSize: '12px', marginTop: '5px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <i className="fa-solid fa-circle-exclamation"></i>
                    <span>Staff Code '{formData.employee_code.toUpperCase()}' already exists (assigned to {existingStaffCode.full_name}).</span>
                  </div>
                )}
              </div>

              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Official Email</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData(p => ({ ...p, email: e.target.value }))}
                  placeholder="e.g. rajesh.s@apex.edu"
                  className="form-control"
                  style={{
                    width: '100%',
                    height: '38px',
                    borderRadius: '8px',
                    border: existingStaffEmail ? '1.5px solid #EF4444' : undefined,
                    background: existingStaffEmail ? '#FEF2F2' : undefined
                  }}
                />
                {existingStaffEmail && (
                  <div style={{ color: 'var(--c-danger-fg)', fontSize: '12px', marginTop: '5px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <i className="fa-solid fa-circle-exclamation"></i>
                    <span>Email '{formData.email.toLowerCase()}' already exists for {existingStaffEmail.full_name}.</span>
                  </div>
                )}
              </div>

              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>
                  Phone Number <span style={{ color: 'var(--c-danger-fg)' }}>*</span> <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: 'normal' }}>(10 digits only)</span>
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  value={formData.phone}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                    setFormData(p => ({ ...p, phone: digits }));
                  }}
                  placeholder="e.g. 9876543210"
                  className="form-control"
                  style={{
                    width: '100%',
                    height: '38px',
                    borderRadius: '8px',
                    border: formData.phone && formData.phone.length < 10 ? '1.5px solid #F59E0B' : undefined
                  }}
                />
                {formData.phone && formData.phone.length < 10 && (
                  <div style={{ color: 'var(--c-warning-fg)', fontSize: '12px', marginTop: '4px', fontWeight: '600' }}>
                    {10 - formData.phone.length} more digit(s) required ({formData.phone.length}/10)
                  </div>
                )}
              </div>

              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>
                  Department {formData.staff_type === 'Non-Teaching' ? <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: 'normal' }}>(Optional for Administrative Staff)</span> : <span style={{ color: 'var(--c-danger-fg)' }}>*</span>}
                </label>
                <select
                  required={formData.staff_type === 'Teaching'}
                  value={formData.department_id}
                  onChange={(e) => setFormData(p => ({ ...p, department_id: e.target.value }))}
                  className="form-control"
                  style={{ width: '100%', height: '38px', borderRadius: '8px' }}
                >
                  <option value="">{formData.staff_type === 'Teaching' ? 'Select Faculty Department...' : 'Central Administration / General Operations'}</option>
                  {departments.map(d => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
                {formData.department_id && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px', fontSize: '12px', fontWeight: '600', color: 'var(--c-brand)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(formData.is_hod)}
                      onChange={(e) => setFormData(p => ({ ...p, is_hod: e.target.checked }))}
                      style={{ width: '15px', height: '15px', accentColor: '#4F46E5', cursor: 'pointer' }}
                    />
                    Assign as Head of Department (HOD)
                  </label>
                )}
              </div>

              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Staff Type &amp; Academic Classification</label>
                <select
                  value={formData.staff_type}
                  onChange={(e) => setFormData(p => ({ ...p, staff_type: e.target.value }))}
                  className="form-control"
                  style={{ width: '100%', height: '38px', borderRadius: '8px' }}
                >
                  <option value="Teaching">Teaching (Faculty / Professor / Lecturer)</option>
                  <option value="Non-Teaching">Non-Teaching (Administrative / Support Staff)</option>
                </select>
              </div>

              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Employment Type</label>
                <select
                  value={formData.employment_type || ''}
                  onChange={(e) => setFormData({ ...formData, employment_type: e.target.value })}
                  className="form-control"
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                >
                  <option value="">-- Select Employment Type --</option>
                  {(employmentTypes.length > 0 ? employmentTypes : ['Regular', 'Contract', 'Visiting', 'Probation']).map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                  {formData.employment_type && !(employmentTypes.length > 0 ? employmentTypes : ['Regular', 'Contract', 'Visiting', 'Probation']).includes(formData.employment_type) && (
                    <option value={formData.employment_type}>{formData.employment_type}</option>
                  )}
                </select>
                <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '4px' }}>Decides which leave types and yearly quotas apply (HR → HR Settings → Leave Policies).</div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px' }}>
                  Joining Date
                </label>
                <IndianDateInput
                  value={formData.joining_date || ''}
                  onChange={(val) => setFormData({ ...formData, joining_date: val })}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Designation</label>
                <input
                  type="text"
                  list="hr-designations-datalist"
                  value={formData.designation_name}
                  onChange={(e) => setFormData(p => ({ ...p, designation_name: e.target.value }))}
                  placeholder="e.g. Associate Professor"
                  className="form-control"
                  style={{ width: '100%', height: '38px', borderRadius: '8px' }}
                />
                <datalist id="hr-designations-datalist">
                  {designations.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>

              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: '700', marginBottom: '6px', display: 'block' }}>Basic Salary (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={formData.base_salary}
                  onChange={(e) => setFormData(p => ({ ...p, base_salary: e.target.value }))}
                  className="form-control"
                  style={{ width: '100%', height: '38px', borderRadius: '8px' }}
                />
              </div>

              {/* Enterprise IT Governance Notice */}
              <div style={{ background: 'rgba(99, 102, 241, 0.06)', border: '1px solid rgba(99, 102, 241, 0.2)', borderRadius: '10px', padding: '12px 14px', marginBottom: '20px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                  <i className="fa-solid fa-shield-halved" style={{ color: 'var(--c-brand)', marginTop: '2px', fontSize: '13px' }}></i>
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-brand)' }}>Login access</div>
                    <div style={{ fontSize: '12px', color: 'var(--c-text)', marginTop: '2px', lineHeight: '1.4' }}>
                      HR onboards the employee profile. Portal login credentials, passwords, and security Access Groups are provisioned by the Central IT Administrator in <strong>System Settings → Users &amp; Logins</strong>.
                    </div>
                  </div>
                </div>
              </div>

              {formError && (
                <div style={{ background: 'var(--c-danger-bg)', border: '1.5px solid #FCA5A5', color: '#991B1B', padding: '10px 14px', borderRadius: '8px', marginBottom: '14px', fontSize: '12.5px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-circle-exclamation" style={{ fontSize: '16px', color: 'var(--c-danger-fg)', flexShrink: 0 }}></i>
                  <span style={{ fontWeight: '600' }}>{formError}</span>
                </div>
              )}

              <div style={{ display: 'flex', gap: '8px' }}>
                {editingStaffId && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="btn btn-outline"
                    style={{ padding: '11px 14px', fontWeight: '700', borderRadius: '8px', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={Boolean(existingStaffCode || existingStaffEmail)}
                  style={{
                    flex: 1,
                    width: '100%',
                    padding: '11px',
                    fontWeight: '700',
                    borderRadius: '8px',
                    background: (existingStaffCode || existingStaffEmail) ? '#9CA3AF' : (editingStaffId ? '#4F46E5' : '#059669'),
                    border: 'none',
                    color: '#fff',
                    cursor: (existingStaffCode || existingStaffEmail) ? 'not-allowed' : 'pointer',
                    boxShadow: (existingStaffCode || existingStaffEmail) ? 'none' : '0 4px 12px rgba(5, 150, 105, 0.25)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px'
                  }}
                >
                  <i className={`fa-solid ${editingStaffId ? 'fa-floppy-disk' : 'fa-user-plus'}`}></i>
                  {editingStaffId ? 'Update Staff Profile' : 'Save Staff Profile'}
                </button>
              </div>
            </form>
          </div>
          )}

          {/* Employee Directory Table Card */}
          <div className="card" style={{ padding: '22px', borderRadius: '14px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)' }}>
            <div style={{ marginBottom: '16px' }}>
              <h2 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                Active Institutional Staff ({totalItems})
              </h2>
              <ListFilters
                search={search}
                onSearchChange={setSearch}
                searchPlaceholder="Search staff name, email, phone, or code..."
                statusChips={[
                  { value: 'All', label: 'All Statuses', count: counts?.all },
                  { value: 'active', label: 'Active', count: counts?.ACTIVE },
                  { value: 'inactive', label: 'Inactive', count: counts?.INACTIVE },
                ]}
                activeStatus={statusFilter}
                onStatusChange={(val) => setFilter('status', val === 'All' ? '' : val)}
                extraFilters={[
                  {
                    key: 'departmentId',
                    label: 'Department',
                    value: deptFilter,
                    options: [
                      { value: 'All', label: 'All Departments' },
                      ...departments.map((d) => ({ value: d.id, label: d.name })),
                    ],
                    onChange: (val) => setFilter('departmentId', val === 'All' ? '' : val),
                  },
                ]}
                onReset={resetFilters}
                onExport={handleExportRoster}
                exporting={exporting}
                exportWarning={exportWarning}
                isTruncated={isTruncated}
                total={totalItems}
              />
            </div>

            <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
              <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-main, #f8fafc)', borderBottom: '1px solid var(--border-color)' }}>
                    <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>CODE</th>
                    <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>EMPLOYEE NAME</th>
                    <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>DEPARTMENT &amp; ROLE</th>
                    <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'right' }}>BASE SALARY</th>
                    <th style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', textAlign: 'right' }}>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <TableSkeletonLoader columns={5} rows={pageSize || 5} />
                  ) : paginatedEmployees.length === 0 ? (
                    <tr>
                      <td colSpan="5" style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
                        <i className="fa-solid fa-users" style={{ fontSize: '28px', opacity: 0.3, marginBottom: '8px', display: 'block' }}></i>
                        No staff members found in database matching your filters.
                      </td>
                    </tr>
                  ) : (
                    paginatedEmployees.map((e) => (
                      <tr key={e.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '14px 16px', whiteSpace: 'nowrap' }}>
                          <span style={{ fontWeight: '700', color: 'var(--c-success-fg)', background: 'rgba(5, 150, 105, 0.08)', padding: '3px 8px', borderRadius: '6px', fontFamily: 'monospace' }}>
                            {e.employee_code}
                          </span>
                        </td>
                        <td style={{ padding: '14px 16px' }}>
                          <strong style={{ color: 'var(--text-primary)' }}>{e.full_name}</strong>
                          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{e.email}</div>
                        </td>
                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{e.designation_name}</span>
                            {e.employment_type && (
                              <span style={{ fontSize: '12px', fontWeight: '700', padding: '2px 7px', borderRadius: '999px', background: 'var(--c-info-bg)', color: '#0369A1' }}>
                                {e.employment_type}
                              </span>
                            )}
                            {e.is_hod && (
                              <span style={{ fontSize: '12px', fontWeight: '700', padding: '2px 7px', borderRadius: '999px', background: 'var(--c-brand-tint)', color: 'var(--c-brand)' }}>
                                HOD
                              </span>
                            )}
                          </div>
                          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{e.department_name}</span>
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: '700', color: 'var(--c-success-fg)' }}>
                          {e.base_salary === null ? <span style={{ color: 'var(--c-text-muted)', fontWeight: 500 }}>Restricted</span> : `₹${e.base_salary.toLocaleString('en-IN')}`}
                        </td>
                        <td style={{ padding: '14px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {canManageStaff && <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(e)}
                              className="btn btn-outline"
                              style={{ padding: '5px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid #4F46E5', color: 'var(--c-brand)', cursor: 'pointer' }}
                              title="Edit Staff"
                            >
                              <i className="fa-solid fa-pen"></i>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemove(e.id, e.full_name)}
                              className="btn btn-outline"
                              style={{ padding: '5px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid #EF4444', color: 'var(--c-danger-fg)', cursor: 'pointer' }}
                              title="Remove Staff"
                            >
                              <i className="fa-solid fa-trash"></i>
                            </button>
                          </div>}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination
              currentPage={currentPage}
              totalItems={totalItems}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              itemName="employees"
            />
          </div>

        </div>

        {/* Institutional Bulk Excel / CSV Onboarding Modal */}
        {isBulkModalOpen && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(15, 23, 42, 0.65)',
              backdropFilter: 'blur(4px)',
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px'
            }}
          >
            <div
              style={{
                background: 'var(--c-surface)',
                borderRadius: '16px',
                maxWidth: '960px',
                width: '100%',
                maxHeight: '90vh',
                display: 'flex',
                flexDirection: 'column',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                overflow: 'hidden',
                border: '1px solid var(--c-border)'
              }}
            >
              {/* Modal Header */}
              <div
                style={{
                  padding: '20px 24px',
                  borderBottom: '1px solid var(--c-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: 'var(--c-surface-subtle)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div
                    style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '10px',
                      background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#fff',
                      fontSize: '18px',
                      boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)'
                    }}
                  >
                    <i className="fa-solid fa-file-excel"></i>
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                      Institutional Bulk Staff Onboarding
                    </h3>
                    <p style={{ margin: '3px 0 0', fontSize: '12.5px', color: 'var(--c-text-muted)' }}>
                      Upload staff rosters in Excel (.xlsx) or CSV format with real-time duplicate checking.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsBulkModalOpen(false)}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '18px',
                    color: 'var(--c-text-muted)',
                    cursor: 'pointer',
                    padding: '6px'
                  }}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              {/* Modal Body */}
              <div style={{ padding: '18px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '20px' }}>
                
                {bulkReport ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div style={{ textAlign: 'center', padding: '12px 0 8px' }}>
                      <div style={{ width: '54px', height: '54px', borderRadius: '50%', background: 'var(--c-success-bg)', color: '#166534', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px', marginBottom: '10px' }}>
                        <i className="fa-solid fa-circle-check"></i>
                      </div>
                      <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                        Bulk Staff Onboarding Completed
                      </h4>
                      <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--c-text-muted)' }}>
                        Employee profiles have been created in HR and identity shells queued for IT provisioning.
                      </p>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                      <div style={{ padding: '14px', borderRadius: '10px', background: 'var(--c-surface-subtle)', border: '1px solid var(--c-border)', textAlign: 'center' }}>
                        <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--c-text-muted)' }}>Total Processed</div>
                        <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-text-strong)', marginTop: '2px' }}>{bulkReport.total || parsedRows.length}</div>
                      </div>
                      <div style={{ padding: '14px', borderRadius: '10px', background: '#F0FDF4', border: '1px solid #BBF7D0', textAlign: 'center' }}>
                        <div style={{ fontSize: '12px', fontWeight: '600', color: '#166534' }}>Successfully Onboarded</div>
                        <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-success-fg)', marginTop: '2px' }}>{bulkReport.imported || 0}</div>
                      </div>
                      <div style={{ padding: '14px', borderRadius: '10px', background: (bulkReport.failed > 0 || parsedRows.some(r => !r.isValid)) ? '#FEF2F2' : '#F8FAFC', border: (bulkReport.failed > 0 || parsedRows.some(r => !r.isValid)) ? '1px solid #FECACA' : '1px solid #E2E8F0', textAlign: 'center' }}>
                        <div style={{ fontSize: '12px', fontWeight: '600', color: (bulkReport.failed > 0 || parsedRows.some(r => !r.isValid)) ? '#991B1B' : '#64748B' }}>Skipped / Conflicts</div>
                        <div style={{ fontSize: '20px', fontWeight: '700', color: (bulkReport.failed > 0 || parsedRows.some(r => !r.isValid)) ? '#B91C1C' : '#0F172A', marginTop: '2px' }}>
                          {(bulkReport.failed || 0) + (parsedRows.filter(r => !r.isValid).length)}
                        </div>
                      </div>
                    </div>

                    {/* Detailed list of what was skipped and why */}
                    {((bulkReport.errors && bulkReport.errors.length > 0) || parsedRows.some(r => !r.isValid)) && (
                      <div style={{ marginTop: '8px' }}>
                        <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-danger-fg)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <i className="fa-solid fa-triangle-exclamation"></i>
                          <span>Audit of Skipped Rows &amp; Reasons:</span>
                        </div>
                        <div style={{ border: '1px solid #FECACA', borderRadius: '8px', overflowX: 'auto', maxHeight: '200px' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                            <thead style={{ background: 'var(--c-danger-bg)', position: 'sticky', top: 0 }}>
                              <tr>
                                <th style={{ padding: '8px 12px', textAlign: 'left', color: '#991B1B', fontWeight: '700' }}>Row</th>
                                <th style={{ padding: '8px 12px', textAlign: 'left', color: '#991B1B', fontWeight: '700' }}>Staff Code / Email</th>
                                <th style={{ padding: '8px 12px', textAlign: 'left', color: '#991B1B', fontWeight: '700' }}>Reason Not Onboarded</th>
                              </tr>
                            </thead>
                            <tbody>
                              {parsedRows.filter(r => !r.isValid).map((r, i) => (
                                <tr key={`sk-${i}`} style={{ borderBottom: '1px solid #FEE2E2', background: '#FFFDFD' }}>
                                  <td style={{ padding: '8px 12px', fontWeight: '700' }}>#{r.rowNumber}</td>
                                  <td style={{ padding: '8px 12px', fontWeight: '600' }}>{r.employee_code} ({r.email})</td>
                                  <td style={{ padding: '8px 12px', color: 'var(--c-danger-fg)', fontWeight: '600' }}>{r.conflictReason}</td>
                                </tr>
                              ))}
                              {(bulkReport.errors || []).map((err, i) => (
                                <tr key={`be-${i}`} style={{ borderBottom: '1px solid #FEE2E2', background: '#FFFDFD' }}>
                                  <td style={{ padding: '8px 12px', fontWeight: '700' }}>#{err.row || '—'}</td>
                                  <td style={{ padding: '8px 12px', fontWeight: '600' }}>{err.code || err.email || '—'}</td>
                                  <td style={{ padding: '8px 12px', color: 'var(--c-danger-fg)', fontWeight: '600' }}>{err.reason}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Step 1: Download Templates */}
                <div
                  style={{
                    background: 'var(--c-surface-subtle)',
                    borderRadius: '12px',
                    padding: '16px 20px',
                    border: '1px solid var(--c-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '14px'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-text-strong)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-solid fa-cloud-arrow-down" style={{ color: 'var(--c-success-fg)' }}></i>
                      <span>Step 1: Download Pre-Formatted Template</span>
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--c-text-muted)' }}>
                      Includes standard column headers pre-filled with all 11 institutional roles.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => handleDownloadSampleExcel('xlsx')}
                      className="btn btn-outline"
                      style={{
                        padding: '8px 14px',
                        fontSize: '12px',
                        fontWeight: '700',
                        borderRadius: '8px',
                        background: 'var(--c-surface)',
                        border: '1.5px solid #10B981',
                        color: 'var(--c-success-fg)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <i className="fa-solid fa-file-excel"></i>
                      <span>Download Sample Excel (.xlsx)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadSampleExcel('csv')}
                      className="btn btn-outline"
                      style={{
                        padding: '8px 14px',
                        fontSize: '12px',
                        fontWeight: '700',
                        borderRadius: '8px',
                        background: 'var(--c-surface)',
                        border: '1.5px solid var(--c-border)',
                        color: 'var(--c-text)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <i className="fa-solid fa-file-csv"></i>
                      <span>Download CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportRoster('xlsx')}
                      className="btn btn-outline"
                      style={{
                        padding: '8px 14px',
                        fontSize: '12px',
                        fontWeight: '700',
                        borderRadius: '8px',
                        background: 'var(--c-surface)',
                        border: '1.5px solid #8B5CF6',
                        color: 'var(--c-brand)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <i className="fa-solid fa-download"></i>
                      <span>Export Current Roster</span>
                    </button>
                  </div>
                </div>

                {/* Step 2: Upload Area */}
                <div>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-text-strong)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <i className="fa-solid fa-cloud-arrow-up" style={{ color: 'var(--c-success-fg)' }}></i>
                    <span>Step 2: Upload Updated Excel (.xlsx) or CSV</span>
                  </div>
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    style={{
                      border: '2px dashed var(--c-border)',
                      borderRadius: '12px',
                      padding: '24px 20px',
                      textAlign: 'center',
                      cursor: 'pointer',
                      background: bulkFileName ? '#F0FDF4' : '#FAFAFA',
                      borderColor: bulkFileName ? '#10B981' : '#CBD5E1',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx, .xls, .csv"
                      onChange={handleFileUpload}
                      style={{ display: 'none' }}
                    />
                    <i className={`fa-solid ${bulkFileName ? 'fa-circle-check' : 'fa-file-excel'}`} style={{ fontSize: '32px', color: bulkFileName ? '#059669' : '#94A3B8', marginBottom: '8px' }}></i>
                    {bulkFileName ? (
                      <div>
                        <div style={{ fontWeight: '700', color: 'var(--c-success-fg)', fontSize: '13.5px' }}>
                          {bulkFileName}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px' }}>
                          Loaded {parsedRows.length} rows. Click to choose another file.
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div style={{ fontWeight: '700', color: 'var(--c-text)', fontSize: '13.5px' }}>
                          Click or drag &amp; drop your Excel (.xlsx) or CSV file here
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '4px' }}>
                          Supports Microsoft Excel (.xlsx, .xls) and CSV (.csv) files
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Step 3: Live Validation Preview */}
                {parsedRows.length > 0 && (
                  <div>
                    {/* Validation Summary Badges */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
                      <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-text-strong)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <i className="fa-solid fa-list-check" style={{ color: 'var(--c-success-fg)' }}></i>
                        <span>Step 3: Verification &amp; Duplicate Audit Preview</span>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <span style={{ fontSize: '12px', padding: '4px 10px', borderRadius: '20px', background: 'var(--c-surface-subtle)', color: 'var(--c-text)', fontWeight: '700' }}>
                          Total: {parsedRows.length}
                        </span>
                        <span style={{ fontSize: '12px', padding: '4px 10px', borderRadius: '20px', background: 'var(--c-success-bg)', color: '#166534', fontWeight: '700' }}>
                          Valid: {parsedRows.filter(r => r.isValid).length}
                        </span>
                        {parsedRows.some(r => !r.isValid) && (
                          <span style={{ fontSize: '12px', padding: '4px 10px', borderRadius: '20px', background: 'var(--c-danger-bg)', color: '#991B1B', fontWeight: '700' }}>
                            Conflicts: {parsedRows.filter(r => !r.isValid).length}
                          </span>
                        )}
                      </div>
                    </div>

                    {parsedRows.some(r => !r.isValid) && (
                      <div style={{ padding: '10px 14px', borderRadius: '8px', background: 'var(--c-danger-bg)', border: '1px solid #FCA5A5', color: '#991B1B', fontSize: '12.5px', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <i className="fa-solid fa-triangle-exclamation"></i>
                        <span>Some rows have existing staff codes or emails. Only the valid rows will be imported.</span>
                      </div>
                    )}

                    {/* Preview Table */}
                    <div style={{ border: '1px solid var(--c-border)', borderRadius: '10px', overflowX: 'auto', maxHeight: '280px' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                        <thead style={{ background: 'var(--c-surface-subtle)', position: 'sticky', top: 0, zIndex: 1 }}>
                          <tr>
                            <th style={{ padding: '10px 12px', textAlign: 'left', fontWeight: '700', color: 'var(--c-text)', borderBottom: '1px solid var(--c-border)' }}>#</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left', fontWeight: '700', color: 'var(--c-text)', borderBottom: '1px solid var(--c-border)' }}>Status</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left', fontWeight: '700', color: 'var(--c-text)', borderBottom: '1px solid var(--c-border)' }}>Code</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left', fontWeight: '700', color: 'var(--c-text)', borderBottom: '1px solid var(--c-border)' }}>Name</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left', fontWeight: '700', color: 'var(--c-text)', borderBottom: '1px solid var(--c-border)' }}>Email</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left', fontWeight: '700', color: 'var(--c-text)', borderBottom: '1px solid var(--c-border)' }}>Department</th>
                            <th style={{ padding: '10px 12px', textAlign: 'left', fontWeight: '700', color: 'var(--c-text)', borderBottom: '1px solid var(--c-border)' }}>Designation</th>
                            <th style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '700', color: 'var(--c-text)', borderBottom: '1px solid var(--c-border)' }}>Salary</th>
                          </tr>
                        </thead>
                        <tbody>
                          {parsedRows.map((r, i) => (
                            <tr
                              key={i}
                              style={{
                                borderBottom: '1px solid #F1F5F9',
                                background: r.isValid ? 'transparent' : '#FFF5F5'
                              }}
                            >
                              <td style={{ padding: '10px 12px', color: 'var(--c-text-muted)' }}>{r.rowNumber}</td>
                              <td style={{ padding: '10px 12px' }}>
                                {r.isValid ? (
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '12px', background: 'var(--c-success-bg)', color: 'var(--c-success-fg)', fontSize: '12px', fontWeight: '700' }}>
                                    <i className="fa-solid fa-circle-check"></i> Ready
                                  </span>
                                ) : (
                                  <div>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '12px', background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', fontSize: '12px', fontWeight: '700' }}>
                                      <i className="fa-solid fa-circle-exclamation"></i> Skipped
                                    </span>
                                    <div style={{ fontSize: '12px', color: 'var(--c-danger-fg)', marginTop: '4px', fontWeight: '600', maxWidth: '240px', lineHeight: '1.3' }}>
                                      {r.conflictReason}
                                    </div>
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: '10px 12px', fontWeight: '700', color: r.isValid ? '#1E293B' : '#991B1B' }}>
                                {r.employee_code}
                              </td>
                              <td style={{ padding: '10px 12px', fontWeight: '600' }}>
                                {r.first_name} {r.last_name || ''}
                              </td>
                              <td style={{ padding: '10px 12px', color: 'var(--c-text-muted)' }}>
                                {r.email}
                              </td>
                              <td style={{ padding: '10px 12px', color: 'var(--c-text)' }}>
                                <div style={{ fontWeight: '600' }}>{r.department}</div>
                                {r.deptWarning && (
                                  <div style={{ fontSize: '12px', color: 'var(--c-warning-fg)', background: 'var(--c-warning-bg)', padding: '2px 6px', borderRadius: '4px', marginTop: '3px', display: 'inline-block' }}>
                                    <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: '4px' }}></i>
                                    {r.deptWarning}
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: '10px 12px', color: 'var(--c-text)' }}>
                                {r.designation}
                              </td>
                              <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '700', color: 'var(--c-success-fg)' }}>
                                ₹{Number(r.base_salary).toLocaleString('en-IN')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                </>
                )}

              </div>

              {/* Modal Footer */}
              <div
                style={{
                  padding: '16px 24px',
                  borderTop: '1px solid var(--c-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: 'var(--c-surface-subtle)'
                }}
              >
                {bulkReport ? (
                  <div style={{ display: 'flex', width: '100%', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setIsBulkModalOpen(false);
                        setParsedRows([]);
                        setBulkFileName('');
                        setBulkReport(null);
                      }}
                      className="btn btn-primary"
                      style={{
                        padding: '10px 24px',
                        borderRadius: '8px',
                        fontSize: '13px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                        color: '#ffffff',
                        border: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        boxShadow: '0 4px 14px rgba(16, 185, 129, 0.3)'
                      }}
                    >
                      <i className="fa-solid fa-check"></i>
                      <span>Done &amp; View Staff Roster</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsBulkModalOpen(false)}
                      className="btn btn-outline"
                      style={{
                        padding: '9px 18px',
                        borderRadius: '8px',
                        fontSize: '13px',
                        fontWeight: '600',
                        cursor: 'pointer',
                        background: 'var(--c-surface)',
                        border: '1px solid var(--c-border)',
                        color: 'var(--c-text)'
                      }}
                    >
                      Cancel
                    </button>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                      {parsedRows.filter(r => r.isValid).length > 0 && (
                        <span style={{ fontSize: '13px', color: 'var(--c-success-fg)', fontWeight: '600' }}>
                          {parsedRows.filter(r => r.isValid).length} ready to onboard
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={parsedRows.filter(r => r.isValid).length === 0 || bulkImporting}
                        onClick={handleBulkSubmit}
                        className="btn btn-primary"
                        style={{
                          padding: '10px 22px',
                          borderRadius: '8px',
                          fontSize: '13px',
                          fontWeight: '700',
                          cursor: parsedRows.filter(r => r.isValid).length === 0 || bulkImporting ? 'not-allowed' : 'pointer',
                          background: parsedRows.filter(r => r.isValid).length === 0 || bulkImporting ? '#94A3B8' : 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                          color: '#ffffff',
                          border: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '8px',
                          boxShadow: parsedRows.filter(r => r.isValid).length === 0 || bulkImporting ? 'none' : '0 4px 14px rgba(16, 185, 129, 0.3)'
                        }}
                      >
                        {bulkImporting ? (
                          <>
                            <i className="fa-solid fa-spinner fa-spin"></i>
                            <span>Importing Records...</span>
                          </>
                        ) : (
                          <>
                            <i className="fa-solid fa-users-gear"></i>
                            <span>Import {parsedRows.filter(r => r.isValid).length} Valid Employees</span>
                          </>
                        )}
                      </button>
                    </div>
                  </>
                )}
              </div>

            </div>
          </div>
        )}

        <ConfirmDialog />

        {createdCreds && (
          <div style={{ position: 'fixed', inset: 0, zIndex: 99999, background: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
            <div role="dialog" aria-modal="true" style={{ background: 'var(--card-bg, #ffffff)', borderRadius: '18px', maxWidth: '460px', width: '100%', padding: '26px', border: '1px solid var(--border-color, var(--c-border))', boxShadow: '0 24px 48px rgba(0,0,0,0.2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                  <i className="fa-solid fa-key"></i>
                </div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--text-primary, #1e293b)' }}>Staff Portal Credentials (Shown Once)</h3>
              </div>
              <p style={{ margin: '0 0 14px', fontSize: '13px', color: 'var(--text-secondary, #64748b)', lineHeight: 1.5 }}>
                Share these one-time login credentials with <strong>{createdCreds.name}</strong>. They will be prompted to change their password on first sign-in.
              </p>
              <div style={{ background: 'rgba(99, 102, 241, 0.06)', border: '1px solid rgba(99, 102, 241, 0.2)', borderRadius: '10px', padding: '12px 14px', marginBottom: '18px', fontSize: '13px', lineHeight: 1.7 }}>
                <div><strong>College Code:</strong> <code>{createdCreds.collegeCode}</code></div>
                <div><strong>Login Address:</strong> <code>{createdCreds.loginUrl}</code></div>
                <div><strong>Employee Code:</strong> <code>{createdCreds.employeeCode}</code></div>
                <div><strong>Email:</strong> <code>{createdCreds.email}</code></div>
                <div><strong>One-Time Password:</strong> <code style={{ fontWeight: 700, color: 'var(--c-brand)' }}>{createdCreds.temporaryPassword}</code></div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => navigator.clipboard?.writeText(`College Code: ${createdCreds.collegeCode}\nLogin Address: ${createdCreds.loginUrl}\nEmail: ${createdCreds.email}\nEmployee Code: ${createdCreds.employeeCode}\nOne-Time Password: ${createdCreds.temporaryPassword}`)}
                >
                  <i className="fa-solid fa-copy me-1"></i> Copy
                </button>
                <button type="button" className="btn btn-primary" onClick={() => setCreatedCreds(null)}>
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </>
  );
};

export default OrgHrEmployeesIndex;
