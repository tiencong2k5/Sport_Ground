type Method = 'get' | 'patch' | 'put';

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const object = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, required });
const array = (items: unknown) => ({ type: 'array', items });
const str = (format?: string) => format ? { type: 'string', format } : { type: 'string' };
const int = (minimum: number, maximum: number) => ({ type: 'integer', minimum, maximum });
const response = (description: string, schema: unknown) => ({ description, content: { 'application/json': { schema } } });
const pathParam = (name: string) => ({ name, in: 'path', required: true, schema: str('uuid') });
const dateRange = ['startAt', 'endAt'].map((name) => ({ name, in: 'query', required: true, schema: str('date-time') }));
function operation(summary: string, out: unknown, opts: { id?: string; input?: string; quote?: boolean; internal?: boolean } = {}) {
  return {
    summary,
    security: [opts.internal ? { serviceToken: [] } : { bearer: [] }],
    parameters: [...(opts.id ? [pathParam(opts.id)] : []), ...(opts.quote ? dateRange : [])],
    ...(opts.input ? { requestBody: { required: true, content: { 'application/json': { schema: ref(opts.input) } } } } : {}),
    responses: {
      200: response('OK', out),
      400: response('Invalid body, ID or time range', ref('ApiError')),
      401: response('Missing or invalid credentials', ref('ApiError')),
      403: response('Owner role or approved account required', ref('ApiError')),
      404: response('Resource not found', ref('ApiError')),
      ...(opts.internal ? { 409: response('Field is closed, blocked or outside operating rules', ref('ApiError')) } : {}),
    },
  };
}

const number = { type: 'number' };
const location = { name: str(), address: str(), district: str(), city: str(), phone: str(), description: str(), latitude: number, longitude: number };
const hours = object({ dayOfWeek: int(0, 6), openMinute: int(0, 1439), closeMinute: int(0, 1440), isClosed: { type: 'boolean' } }, ['dayOfWeek', 'openMinute', 'closeMinute', 'isClosed']);
const priceRule = object({ name: str(), dayOfWeek: { ...int(0, 6), nullable: true }, startTime: { type: 'string', example: '06:00' }, endTime: { type: 'string', example: '22:00' }, pricePerHour: int(0, 100_000_000), priority: { type: 'integer' }, effectiveFrom: { ...str('date'), nullable: true }, effectiveTo: { ...str('date'), nullable: true } }, ['name', 'startTime', 'endTime', 'pricePerHour']);
const paths: Record<string, Partial<Record<Method, unknown>>> = {
  '/health': { get: { summary: 'Owner storage readiness', responses: { 200: response('Connected', object({ status: str(), service: str(), database: str() })), 503: response('Unavailable', ref('ApiError')) } } },
  '/owner/venues': { get: operation('List owner venues', array(ref('Venue'))) },
  '/owner/venues/{venueId}': { get: operation('Read one owner venue', ref('Venue'), { id: 'venueId' }), patch: operation('Update venue information', ref('Venue'), { id: 'venueId', input: 'VenueUpdate' }) },
  '/owner/venues/{venueId}/hours': { put: operation('Replace weekly operating hours', array(hours), { id: 'venueId', input: 'SetHours' }) },
  '/owner/venues/{venueId}/fields': { get: operation('List fields in one owner venue', array(ref('Field')), { id: 'venueId' }) },
  '/owner/fields/{fieldId}': { get: operation('Read one owner field', ref('Field'), { id: 'fieldId' }) },
  '/owner/fields/{fieldId}/price-rules': { get: operation('Read price rules', array(ref('PriceRule')), { id: 'fieldId' }), put: operation('Replace price rules', array(ref('PriceRule')), { id: 'fieldId', input: 'SetRules' }) },
  '/owner/fields/{fieldId}/price-quote': { get: operation('Price a range for an owner field', ref('Quote'), { id: 'fieldId', quote: true }) },
  '/internal/owner/fields/{fieldId}/operational-quote': { get: operation('Check field rules and calculate quote (not reservation or booking availability)', ref('OperationalQuote'), { id: 'fieldId', quote: true, internal: true }) },
};

export const ownerOpenApi = {
  openapi: '3.0.3',
  info: { title: 'Sport Ground Owner Service', version: '1.0.0' },
  servers: [{ url: '/api/v1' }],
  paths,
  components: {
    securitySchemes: {
      bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      serviceToken: { type: 'apiKey', in: 'header', name: 'X-Owner-Service-Token' },
    },
    schemas: {
      ApiError: object({ statusCode: { type: 'integer' }, message: { oneOf: [str(), array(str())] }, error: str(), path: str(), timestamp: str('date-time') }, ['statusCode', 'message']),
      Venue: object({ id: str('uuid'), ...location, phone: { ...str(), nullable: true }, description: { ...str(), nullable: true }, latitude: { ...number, nullable: true }, longitude: { ...number, nullable: true }, isActive: { type: 'boolean' }, status: str(), imageUrls: array(str()), slotMinutes: { type: 'integer' }, fields: array(ref('Field')), hours: array({ allOf: [hours, object({ slotDuration: { type: 'integer' } })] }) }),
      VenueUpdate: object(location),
      Field: object({ id: str('uuid'), name: str(), sportType: str(), description: { ...str(), nullable: true }, pricePerHour: number, slotDuration: { type: 'integer' }, isActive: { type: 'boolean' }, venueId: str('uuid'), imageUrls: array(str()), priceRules: array(ref('PriceRule')), venue: object({ id: str('uuid'), name: str(), address: str() }) }),
      SetHours: object({ days: { ...array(hours), minItems: 7, maxItems: 7 } }, ['days']),
      PriceRule: { allOf: [priceRule, object({ id: str('uuid'), status: str(), dayOfWeek: { ...int(0, 6), nullable: true }, effectiveFrom: { ...str('date'), nullable: true }, effectiveTo: { ...str('date'), nullable: true } })] },
      SetRules: object({ rules: { ...array(ref('PriceRule')), maxItems: 48 } }, ['rules']),
      PriceSegment: object({ date: str('date'), startMinute: int(0, 1440), endMinute: int(0, 1440), pricePerHour: number, amount: number, name: str(), dayOfWeek: int(0, 6) }),
      Quote: object({ segments: array(ref('PriceSegment')), totalPrice: number, quoteVersion: str() }, ['segments', 'totalPrice']),
      OperationalQuote: { allOf: [ref('Quote'), object({ fieldId: str('uuid'), startAt: str('date-time'), endAt: str('date-time'), slotMinutes: { type: 'integer' }, field: ref('Field') }, ['fieldId', 'startAt', 'endAt', 'slotMinutes'])] },
    },
  },
};
