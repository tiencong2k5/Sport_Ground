import { BlocksManager } from '../components/BlocksManager'
import { PriceRulesEditor } from '../components/PriceRulesEditor'
import { Card, Loading, Notice, PageHeader } from '../components/ui'
import { getField } from '../owner.api'
import { formatMoney } from '../owner.format'
import { useAsync } from '../useAsync'

export function FieldDetailPage({ fieldId }: { fieldId: string }) {
  const field = useAsync(`field:${fieldId}`, () => getField(fieldId))

  if (!field.data) {
    return field.error ? <Notice>{field.error}</Notice> : <Loading />
  }
  const data = field.data

  return (
    <>
      <PageHeader
        eyebrow={data.venue.name}
        title={data.name}
        actions={
          <>
            <a className="owner-button" href={`#/venues/${data.venue.id}`}>
              ← {data.venue.name}
            </a>
            <a className="owner-button" href={`#/schedule?venue=${data.venue.id}&field=${data.id}`}>
              Xem lịch sân
            </a>
          </>
        }
      >
        {data.sportType} · giá mặc định {formatMoney(data.pricePerHour)}/giờ
        {!data.isActive && ' · Đang tạm ngừng'}
      </PageHeader>

      <Card title="Bảng giá theo giờ">
        <PriceRulesEditor
          fieldId={data.id}
          defaultPrice={data.pricePerHour}
          rules={data.priceRules}
          onSaved={field.reload}
        />
      </Card>

      <Card title="Khóa lịch bảo trì">
        <BlocksManager fieldId={data.id} />
      </Card>
    </>
  )
}
