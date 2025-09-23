
import * as React from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export interface GridColDef {
  field: string;
  headerName: string;
  accessorKey: string;
  width?: number;
  flex?: number;
  cell?: (row: any) => React.ReactNode;
}

export interface DataGridProps {
  columns: GridColDef[];
  data: any[];
  loading?: boolean;
  getRowId?: (row: any) => string | number;
}

export function DataGrid({ columns, data, loading, getRowId }: DataGridProps) {
  return (
    <div className="border rounded-md">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead 
                key={column.field} 
                style={{ width: column.width ? `${column.width}px` : 'auto' }}
              >
                {column.headerName}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-24 text-center">
                Loading...
              </TableCell>
            </TableRow>
          ) : data.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="h-24 text-center">
                No results.
              </TableCell>
            </TableRow>
          ) : (
            data.map((row) => (
              <TableRow key={getRowId ? getRowId(row) : row.id}>
                {columns.map((column) => (
                  <TableCell key={`${row.id}-${column.field}`}>
                    {column.cell
                      ? column.cell(row)
                      : row[column.field]}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
