import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';
import { useAppSelector } from '@/store/hooks';
import { 
  Users, 
  Video, 
  Calendar, 
  RefreshCw, 
  Edit, 
  Trash2, 
  CheckCircle,
  AlertCircle,
  History,
  Search
} from 'lucide-react';
import { format } from 'date-fns';

interface Material {
  _id: string;
  id?: string;
  title: string;
  type: string;
  url?: string;
}

interface SelectionEntry {
  materialId: {
    _id: string;
    title: string;
    type: string;
  };
  selectedAt: string;
}

interface UserHistory {
  _id: string;
  userId: {
    _id: string;
    first_name: string;
    last_name: string;
    email: string;
  };
  selections: SelectionEntry[];
}

interface UserMaterialSelectionManagerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sectionId: string;
  sectionName: string;
  materials: Material[];
  currentSelections?: any[];
  onSelectionChanged?: () => void;
}

export const UserMaterialSelectionManager: React.FC<UserMaterialSelectionManagerProps> = ({
  open,
  onOpenChange,
  sectionId,
  sectionName,
  materials,
  currentSelections = [],
  onSelectionChanged
}) => {
  const [loading, setLoading] = useState(false);
  const [histories, setHistories] = useState<UserHistory[]>([]);
  const [editingUser, setEditingUser] = useState<string | null>(null);
  const [newMaterialId, setNewMaterialId] = useState<string>('');
  const [processing, setProcessing] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const user = useAppSelector(state => state.user.user);

  // Fetch section histories when dialog opens (and start with an empty search).
  useEffect(() => {
    if (open && sectionId) {
      setSearchQuery('');
      fetchHistories();
    }
  }, [open, sectionId]);

  // Filter users by name or email. An empty query shows everyone (unchanged behaviour).
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredHistories = normalizedQuery
    ? histories.filter((history) => {
        const fullName = `${history.userId?.first_name ?? ''} ${history.userId?.last_name ?? ''}`.toLowerCase();
        const email = (history.userId?.email ?? '').toLowerCase();
        return fullName.includes(normalizedQuery) || email.includes(normalizedQuery);
      })
    : histories;

  const fetchHistories = async () => {
    if (!user?.accessToken) return;
    
    setLoading(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}${API_ENDPOINTS.curriculum.getSectionHistories}/${sectionId}`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${user.accessToken}`
          },
          credentials: 'include'
        }
      );

      if (response.ok) {
        const result = await response.json();
        if (result.status === 200 && Array.isArray(result.data)) {
          // Mongoose populate returns `null` for userId / selections[].materialId
          // when the referenced doc has been deleted. Strip those out so the
          // render path never touches a null ref.
          const sanitised: UserHistory[] = result.data
            .filter((h: any) => h && h.userId && h.userId._id)
            .map((h: any) => ({
              ...h,
              selections: Array.isArray(h.selections)
                ? h.selections.filter(
                    (s: any) => s && s.materialId && s.materialId._id,
                  )
                : [],
            }));
          setHistories(sanitised);
        } else {
          setHistories([]);
        }
      } else {
        toast.error('Failed to load selection histories');
      }
    } catch (error) {
      console.error('Error fetching histories:', error);
      toast.error('Error loading histories');
    } finally {
      setLoading(false);
    }
  };

  const handleChangeMaterialSelection = async (targetUserId: string) => {
    if (!user?.accessToken || !newMaterialId) {
      toast.error('Please select a new material');
      return;
    }

    setProcessing(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}${API_ENDPOINTS.curriculum.adminChangeMaterialSelection}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${user.accessToken}`
          },
          credentials: 'include',
          body: JSON.stringify({
            targetUserId,
            sectionId,
            newMaterialId
          })
        }
      );

      const result = await response.json();

      if (response.ok && result.status === 200) {
        toast.success('Material selection changed successfully');
        setEditingUser(null);
        setNewMaterialId('');
        fetchHistories();
        onSelectionChanged?.();
      } else {
        toast.error(result.message || 'Failed to change selection');
      }
    } catch (error) {
      console.error('Error changing selection:', error);
      toast.error('Error changing selection');
    } finally {
      setProcessing(false);
    }
  };

  const handleRemoveFromHistory = async (targetUserId: string, materialId: string) => {
    if (!user?.accessToken) return;

    setProcessing(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}${API_ENDPOINTS.curriculum.adminRemoveFromHistory}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${user.accessToken}`
          },
          credentials: 'include',
          body: JSON.stringify({
            targetUserId,
            sectionId,
            materialId
          })
        }
      );

      const result = await response.json();

      if (response.ok && result.status === 200) {
        toast.success('Material removed from history');
        fetchHistories();
        onSelectionChanged?.();
      } else {
        toast.error(result.message || 'Failed to remove from history');
      }
    } catch (error) {
      console.error('Error removing from history:', error);
      toast.error('Error removing from history');
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteCurrentSelection = (targetUserId: string) => {
    setUserToDelete(targetUserId);
    setDeleteDialogOpen(true);
  };

  const confirmDeleteCurrentSelection = async () => {
    if (!user?.accessToken || !userToDelete) {
      toast.error('Authentication required');
      return;
    }

    setProcessing(true);
    setDeleteDialogOpen(false);
    
    try {
      const response = await fetch(
        `${API_BASE_URL}${API_ENDPOINTS.curriculum.adminDeleteCurrentSelection}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${user.accessToken}`
          },
          credentials: 'include',
          body: JSON.stringify({
            targetUserId: userToDelete,
            sectionId
          })
        }
      );

      const result = await response.json();

      if (response.ok && result.status === 200) {
        toast.success('Current selection deleted successfully');
        fetchHistories();
        onSelectionChanged?.();
      } else {
        toast.error(result.message || 'Failed to delete current selection');
      }
    } catch (error) {
      console.error('Error deleting current selection:', error);
      toast.error('Error deleting current selection');
    } finally {
      setProcessing(false);
      setUserToDelete(null);
    }
  };

  // Get current selection for a user
  const getCurrentSelection = (userId: string) => {
    return currentSelections.find(sel => {
      const selUserId = sel.userId?._id || sel.userId;
      return String(selUserId) === String(userId);
    });
  };

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Manage User Material Selections - {sectionName}
          </DialogTitle>
          <DialogDescription>
            View and modify user material selections for this section. You can change a user's current selection or remove items from their history to allow reselection.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-4 py-4">
          {/* Search + Refresh */}
          <div className="flex items-center justify-between gap-2">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
              <Input
                type="text"
                placeholder="Search by name or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
                disabled={loading || histories.length === 0}
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchHistories}
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>

          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-32 w-full" />
              ))}
            </div>
          ) : histories.length === 0 ? (
            <div className="text-center py-12 bg-gray-50 rounded-lg">
              <History className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No Selection History</h3>
              <p className="text-gray-600">
                No users have made material selections in this section yet.
              </p>
            </div>
          ) : filteredHistories.length === 0 ? (
            <div className="text-center py-12 bg-gray-50 rounded-lg">
              <Search className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No matching users</h3>
              <p className="text-gray-600">
                No user matches "{searchQuery.trim()}". Try a different name or email.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredHistories.map((history) => {
                if (!history?.userId?._id) return null;
                const currentSelection = getCurrentSelection(history.userId._id);
                const currentMaterial = currentSelection?.materialId;
                
                return (
                  <Card key={history._id}>
                    <CardHeader className="pb-3">
                      <CardTitle className="flex items-center justify-between text-lg">
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4" />
                          {history.userId.first_name ?? ''} {history.userId.last_name ?? ''}
                        </div>
                        <Badge variant="secondary" className="text-xs">
                          {history.userId.email ?? '—'}
                        </Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {/* Current Selection */}
                      <div>
                        <h4 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-500" />
                          Current Selection
                        </h4>
                        {currentMaterial ? (
                          <div className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-lg">
                            <div className="flex items-center gap-3">
                              <Video className="h-4 w-4 text-green-600" />
                              <div>
                                <p className="font-medium">
                                  {typeof currentMaterial === 'object'
                                    ? (currentMaterial.title ?? 'Untitled')
                                    : String(currentMaterial)}
                                </p>
                                <p className="text-xs text-gray-500">
                                  Selected on {currentSelection?.selectedAt ? format(new Date(currentSelection.selectedAt), 'MMM dd, yyyy') : '—'}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setEditingUser(history.userId._id);
                                  setNewMaterialId('');
                                }}
                              >
                                <Edit className="h-3 w-3 mr-1" />
                                Change
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-red-500 hover:text-red-700 hover:bg-red-50 border-red-200"
                                onClick={() => handleDeleteCurrentSelection(history.userId._id)}
                                disabled={processing}
                                title="Delete current selection"
                              >
                                <Trash2 className="h-3 w-3 mr-1" />
                                Delete
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="p-3 bg-gray-50 border rounded-lg text-gray-500 text-sm">
                            No current selection
                          </div>
                        )}

                        {/* Edit selection form */}
                        {editingUser === history.userId._id && (
                          <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                            <h5 className="text-sm font-medium mb-2">Change Selection</h5>
                            <div className="flex gap-2">
                              <Select
                                value={newMaterialId}
                                onValueChange={setNewMaterialId}
                              >
                                <SelectTrigger className="flex-1">
                                  <SelectValue placeholder="Select new material" />
                                </SelectTrigger>
                                <SelectContent>
                                  {(materials || [])
                                    .filter((material): material is Material => !!material && !!(material._id || material.id))
                                    .map((material) => {
                                      const value = material._id || material.id || '';
                                      return (
                                        <SelectItem key={value} value={value}>
                                          {material.title ?? 'Untitled'}
                                        </SelectItem>
                                      );
                                    })}
                                </SelectContent>
                              </Select>
                              <Button
                                size="sm"
                                onClick={() => handleChangeMaterialSelection(history.userId._id)}
                                disabled={!newMaterialId || processing}
                              >
                                {processing ? 'Saving...' : 'Save'}
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setEditingUser(null);
                                  setNewMaterialId('');
                                }}
                                disabled={processing}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Selection History */}
                      <div>
                        <h4 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
                          <History className="h-4 w-4 text-gray-500" />
                          Selection History ({history.selections.length})
                        </h4>
                        <div className="space-y-2">
                          {history.selections.map((entry, index) => {
                            if (!entry?.materialId?._id) return null;
                            return (
                              <div
                                key={index}
                                className="flex items-center justify-between p-2 bg-gray-50 border rounded-lg"
                              >
                                <div className="flex items-center gap-3">
                                  <Video className="h-4 w-4 text-gray-500" />
                                  <div>
                                    <p className="text-sm font-medium text-gray-700">
                                      {entry.materialId.title ?? 'Untitled'}
                                    </p>
                                    <p className="text-xs text-gray-500">
                                      Selected on {entry.selectedAt ? format(new Date(entry.selectedAt), 'MMM dd, yyyy') : '—'}
                                    </p>
                                  </div>
                                </div>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-red-500 hover:text-red-700 hover:bg-red-50"
                                  onClick={() => handleRemoveFromHistory(
                                    history.userId._id,
                                    entry.materialId._id
                                  )}
                                  disabled={processing}
                                  title="Remove from history to allow reselection"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter className="border-t pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    {/* Delete Confirmation Dialog */}
    <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Current Selection?</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to delete this user's current material selection? 
            The user will need to select a new material to access content in this section.
            This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => setUserToDelete(null)}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={confirmDeleteCurrentSelection}
            className="bg-red-500 hover:bg-red-600"
            disabled={processing}
          >
            {processing ? 'Deleting...' : 'Delete'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
};

export default UserMaterialSelectionManager;

