<?php

namespace App\Http\Controllers;

use App\Helpers\ViewInterface;
use Symfony\Component\HttpFoundation\Response;

class ProfileController
{
    public function __construct(private ViewInterface $view)
    {
    }

    public function index(): Response
    {
        return new Response($this->view->render('profile/index'));
    }

    public function settings(): Response
    {
        return new Response($this->view->render('profile/settings'));
    }
}
