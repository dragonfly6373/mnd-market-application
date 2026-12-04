// Route table (Storefront SAD §4). Every page is its own lazily loaded chunk, as in buyer-web.
import { LoadingState } from '@mnd-market/ui';
import { AppLayout } from './AppLayout.jsx';
import { RouteError } from './RouteError.jsx';

const page = (load, name) => async () => ({ Component: (await load())[name] });

export const routes = [
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <RouteError />,
    hydrateFallbackElement: <LoadingState />,
    children: [
      { index: true, lazy: page(() => import('../pages/HomePage.jsx'), 'HomePage') },
      { path: 'clusters', lazy: page(() => import('../pages/ClusterPickerPage.jsx'), 'ClusterPickerPage') },
      { path: 'stalls/:stallId', lazy: page(() => import('../pages/StallPage.jsx'), 'StallPage') },
      { path: 'search', lazy: page(() => import('../pages/SearchPage.jsx'), 'SearchPage') },
      { path: 'cart', lazy: page(() => import('../pages/CartPage.jsx'), 'CartPage') },
      { path: 'checkout', lazy: page(() => import('../pages/CheckoutPage.jsx'), 'CheckoutPage') },
      { path: 'account', lazy: page(() => import('../pages/AccountPage.jsx'), 'AccountPage') },
      { path: 'account/contact-phones', lazy: page(() => import('../pages/ContactPhonesPage.jsx'), 'ContactPhonesPage') },
      { path: 'account/wallet', lazy: page(() => import('../pages/WalletPage.jsx'), 'WalletPage') },
      { path: 'inbox', lazy: page(() => import('../pages/InboxPage.jsx'), 'InboxPage') },
      { path: 'surveys', lazy: page(() => import('../pages/SurveysPage.jsx'), 'SurveysPage') },
      { path: 'surveys/:surveyId/results', lazy: page(() => import('../pages/SurveyResultsPage.jsx'), 'SurveyResultsPage') },
      { path: 'surveys/:surveyId', lazy: page(() => import('../pages/SurveyAnswerPage.jsx'), 'SurveyAnswerPage') },
      { path: 'bookings', lazy: page(() => import('../pages/BookingsPage.jsx'), 'BookingsPage') },
      { path: 'orders', lazy: page(() => import('../pages/OrdersPage.jsx'), 'OrdersPage') },
      { path: 'orders/:orderId', lazy: page(() => import('../pages/OrderDetailPage.jsx'), 'OrderDetailPage') },
      { path: 'orders/:orderId/payment', lazy: page(() => import('../pages/OrderPaymentPage.jsx'), 'OrderPaymentPage') },
      { path: 'sign-in', lazy: page(() => import('../pages/SignInPage.jsx'), 'SignInPage') },
      { path: '*', lazy: page(() => import('../pages/NotFoundPage.jsx'), 'NotFoundPage') },
    ],
  },
];
