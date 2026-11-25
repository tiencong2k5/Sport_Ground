import { useState } from 'react'
import { FieldsManager } from '../components/FieldsManager'
import { HoursEditor } from '../components/HoursEditor'
import { Card, Loading, Notice, PageHeader } from '../components/ui'
import { VenueForm } from '../components/VenueForm'
import { navigate } from '../navigation'
import { deleteVenue, getVenue, updateVenue } from '../owner.api'
import { errorMessage } from '../owner.format'
import { useAsync } from '../useAsync'

export function VenueDetailPage({ venueId }: { venueId: string }) {
  const venue = useAsync(`venue:${venueId}`, () => getVenue(venueId))
  const [notice, setNotice] = useState<{ tone: 'error' | 'success'; text: string } | null>(null)
  // Tăng sau mỗi lần lưu để form/giờ mở cửa khởi tạo lại từ dữ liệu mới.
  const [revision, setRevision] = useState(0)

  if (!venue.data) {
    return venue.error ? <Notice>{venue.error}</Notice> : <Loading />
  }
  const data = venue.data

  const remove = async () => {
    if (!window.confirm(`Xóa cụm sân “${data.name}”? Thao tác không thể hoàn tác.`)) return
    try {
      const result = await deleteVenue(venueId)
      if (result.deactivated) {
        setNotice({ tone: 'success', text: 'Cụm sân đã có lịch sử đặt nên được chuyển sang ngừng hoạt động.' })
        venue.reload()
      } else {
        navigate('/venues')
      }
    } catch (caught) {
      setNotice({ tone: 'error', text: errorMessage(caught) })
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="CỤM SÂN"
        title={data.name}
        actions={
          <>
            <a className="owner-button" href="#/venues">
              ← Danh sách
            </a>
            <a className="owner-button" href={`#/schedule?venue=${data.id}`}>
              Xem lịch sân
            </a>
          </>
        }
      >
        {data.address}, {data.district}, {data.city}
        {!data.isActive && ' · Đang ngừng hoạt động'}
      </PageHeader>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <Card title={`Sân con (${data.fields.length})`}>
        <FieldsManager venueId={venueId} fields={data.fields} onChanged={venue.reload} />
      </Card>

      <Card title="Giờ mở cửa & khung giờ hoạt động">
        <p className="owner-muted">
          Mỗi ngày được chia thành các khung {data.slotMinutes} phút bắt đầu từ giờ mở cửa. Đổi độ dài khung trong phần
          thông tin cụm sân.
        </p>
        <HoursEditor
          key={`hours-${revision}`}
          venueId={venueId}
          hours={data.hours}
          slotMinutes={data.slotMinutes}
          onSaved={venue.reload}
        />
      </Card>

      <Card title="Thông tin cụm sân">
        <VenueForm
          key={`form-${revision}`}
          venue={data}
          submitLabel="Lưu thông tin"
          onSubmit={async (input) => {
            await updateVenue(venueId, input)
            setNotice({ tone: 'success', text: 'Đã lưu thông tin cụm sân.' })
            setRevision((value) => value + 1)
            venue.reload()
          }}
        />
        <div className="owner-danger-zone">
          {data.isActive ? (
            <button
              className="owner-button"
              onClick={async () => {
                await updateVenue(venueId, { isActive: false })
                venue.reload()
              }}
            >
              Tạm ngừng hoạt động
            </button>
          ) : (
            <button
              className="owner-button"
              onClick={async () => {
                await updateVenue(venueId, { isActive: true })
                venue.reload()
              }}
            >
              Mở lại hoạt động
            </button>
          )}
          <button className="owner-button owner-button--danger" onClick={remove}>
            Xóa cụm sân
          </button>
        </div>
      </Card>
    </>
  )
}
