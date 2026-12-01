import { clientVisitHandlers } from '../clientVisitController.js';

export const {
    create: createClientVisit,
    list: getClientVisitsByEmployee,
    update: updateClientVisit,
    remove: deleteClientVisit,
    photo: getClientVisitAttachment
} = clientVisitHandlers('employee');
