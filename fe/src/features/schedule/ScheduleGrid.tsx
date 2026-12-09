import type { ReactNode } from 'react'

interface ScheduleGridProps<Row, Column, Cell> {
  rows: Row[]
  columns: Column[]
  className: string
  caption?: string
  renderCornerHeader?: ReactNode
  getRowKey: (row: Row, index: number) => string
  getColumnKey: (column: Column, index: number) => string
  renderRowHeader: (row: Row) => ReactNode
  renderColumnHeader: (column: Column) => ReactNode
  getCell: (row: Row, column: Column) => Cell | null | undefined
  renderCell: (
    cell: Cell,
    row: Row,
    column: Column,
    rowIndex: number,
    columnIndex: number,
  ) => ReactNode
  renderEmptyCell?: (row: Row, column: Column) => ReactNode
}

export function ScheduleGrid<Row, Column, Cell>({
  rows,
  columns,
  className,
  caption,
  renderCornerHeader,
  getRowKey,
  getColumnKey,
  renderRowHeader,
  renderColumnHeader,
  getCell,
  renderCell,
  renderEmptyCell,
}: ScheduleGridProps<Row, Column, Cell>) {
  return (
    <table className={className}>
      {caption && <caption>{caption}</caption>}
      <thead>
        <tr>
          <th scope="col">{renderCornerHeader}</th>
          {columns.map((column, index) => (
            <th scope="col" key={getColumnKey(column, index)}>
              {renderColumnHeader(column)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, rowIndex) => (
          <tr key={getRowKey(row, rowIndex)}>
            <th scope="row">{renderRowHeader(row)}</th>
            {columns.map((column, columnIndex) => {
              const cell = getCell(row, column)
              return (
                <td key={getColumnKey(column, columnIndex)}>
                  {cell == null
                    ? renderEmptyCell?.(row, column)
                    : renderCell(cell, row, column, rowIndex, columnIndex)}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
