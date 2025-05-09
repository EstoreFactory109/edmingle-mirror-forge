
import { useState } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";

interface Role {
  id: string;
  name: string;
  description: string;
  type: "DEFAULT" | "CUSTOM";
  usersAssigned: number;
}

const RolesPermissions = () => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  
  const roles: Role[] = [
    {
      id: "01",
      name: "Super Admin",
      description: "This role will give access to all the functionalities of the platform",
      type: "DEFAULT",
      usersAssigned: 1,
    },
    {
      id: "02",
      name: "Admin",
      description: "Branch level admins which have access to all functionalities within the branches they are assigned to",
      type: "DEFAULT",
      usersAssigned: 0,
    },
    {
      id: "03",
      name: "Instructor",
      description: "Instructors can create, edit, and delete the batches assigned to them, along with managing their sessions and curriculum.",
      type: "DEFAULT",
      usersAssigned: 0,
    },
  ];

  const handleAddRole = () => {
    setIsDialogOpen(true);
  };

  const handleRoleAction = (roleId: string, action: string) => {
    toast({
      title: `${action} Role`,
      description: `${action} role with ID: ${roleId}`,
    });
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Roles & Permissions</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Create roles and manage module wise permissions of your users
            </p>
          </div>
          <Button onClick={handleAddRole}>+ New Role</Button>
        </div>

        <div className="bg-white rounded-lg border shadow-sm overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[50px]">#</TableHead>
                <TableHead>Role Name</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Created On</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Users Assigned</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.map((role) => (
                <TableRow key={role.id}>
                  <TableCell>{role.id}</TableCell>
                  <TableCell>{role.name}</TableCell>
                  <TableCell className="max-w-md">{role.description}</TableCell>
                  <TableCell></TableCell>
                  <TableCell>
                    <Badge 
                      variant="outline" 
                      className={role.type === "DEFAULT" ? "bg-gray-100" : "bg-blue-100 text-blue-800"}
                    >
                      {role.type}
                    </Badge>
                  </TableCell>
                  <TableCell>{role.usersAssigned}</TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => handleRoleAction(role.id, "Edit")}>
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleRoleAction(role.id, "Duplicate")}>
                          Duplicate
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleRoleAction(role.id, "View Users")}>
                          View Users
                        </DropdownMenuItem>
                        {role.type !== "DEFAULT" && (
                          <DropdownMenuItem 
                            className="text-destructive" 
                            onClick={() => handleRoleAction(role.id, "Delete")}
                          >
                            Delete
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Create Role Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle>Create New Role</DialogTitle>
            <DialogDescription>
              Create a new role and assign permissions to it.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <label htmlFor="role-name" className="text-sm font-medium">
                Role Name
              </label>
              <input
                id="role-name"
                placeholder="Enter role name"
                className="px-3 py-2 border rounded-md"
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor="role-description" className="text-sm font-medium">
                Description
              </label>
              <textarea
                id="role-description"
                placeholder="Enter role description"
                className="px-3 py-2 border rounded-md"
                rows={3}
              />
            </div>
            <div className="grid gap-2">
              <p className="text-sm font-medium">Permissions</p>
              <p className="text-sm text-muted-foreground">
                You'll be able to set permissions after creating this role.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setIsDialogOpen(false)}>
              Create Role
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
};

export default RolesPermissions;
